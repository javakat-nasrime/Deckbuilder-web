import { describe, expect, it } from 'vitest';
import { CONTENT } from '../src/content/index.js';
import { computeAttunement, nextHighWater, shortfall } from '../src/engine/attunement.js';
import { validateContent } from '../src/engine/content.js';
import { DEFAULT_RULES, type Rules } from '../src/engine/rules.js';
import { generateMap, MAP_FLOORS, type ActMap } from '../src/engine/map.js';
import { attunementNow, mapChoices, rollOffers, runHours, startRun, stepRun } from '../src/engine/run.js';
import { STRATEGIES } from '../src/sim/draftBot.js';
import { playRun } from '../src/sim/runSim.js';
import { deriveSeed, next } from '../src/engine/rng.js';

const rules = (r: Partial<Rules> = {}): Rules => ({ ...DEFAULT_RULES, ...r });
const STARTER = CONTENT.starters.find((s) => s.id === 'noon_vigil')!.cards;

describe('content', () => {
  it('passes validation', () => {
    expect(validateContent(CONTENT)).toEqual([]);
  });
  it('has one starter per pair: 5 attacks, 4 Blocks, 1 signature', () => {
    expect(CONTENT.starters).toHaveLength(10);
    for (const st of CONTENT.starters) expect(st.cards).toHaveLength(10);
  });
});

describe('Attunement formulas', () => {
  const deck = [...STARTER, 'noon_flare', 'noon_zenith_cut', 'noon_hundred_flashes', 'vigil_lantern_guard'];

  it('weighted: basics 0, commons 1, rares 2', () => {
    expect(computeAttunement(deck, CONTENT, rules())).toEqual({ noon: 4, vigil: 1 });
  });

  it('raw: counts every card of the color, minus the starting deck', () => {
    const baseline = { noon: 6, vigil: 6 }; // the starter holds 6 cards of each color (signature counts for both)
    expect(computeAttunement(deck, CONTENT, rules({ attunement: 'raw' }), { baseline })).toEqual({ noon: 3, vigil: 0 });
    // Removing a basic lowers raw Attunement.
    const thinner = deck.filter((_, i) => i !== deck.indexOf('noon_sunstrike'));
    expect(computeAttunement(thinner, CONTENT, rules({ attunement: 'raw' }), { baseline }).noon).toBe(2);
  });

  it('share: removing off-color cards raises the main color', () => {
    const r = rules({ attunement: 'share', shareScale: 25, shareMinDeck: 10 });
    const before = computeAttunement(deck, CONTENT, r).noon!;
    const thinner = deck.filter((id) => !id.startsWith('vigil_'));
    expect(computeAttunement(thinner, CONTENT, r).noon!).toBeGreaterThan(before);
  });

  it('highwater: never drops when a card leaves', () => {
    let hw = nextHighWater(deck, CONTENT, {});
    const removed = deck.filter((id) => id !== 'noon_hundred_flashes');
    hw = nextHighWater(removed, CONTENT, hw);
    expect(computeAttunement(removed, CONTENT, rules({ attunement: 'highwater' }), { highWater: hw }).noon).toBe(4);
    expect(computeAttunement(removed, CONTENT, rules({ attunement: 'weighted' })).noon).toBe(2);
  });

  it('a card counts toward its own requirement', () => {
    const att = computeAttunement([...STARTER, 'noon_flare'], CONTENT, rules());
    expect(shortfall(CONTENT.cards.noon_flare!, att)).toBe(0);
  });
});

describe('run layer', () => {
  const ctx = { content: CONTENT, rules: rules() };

  it('filters rewards to cards within the slack', () => {
    const run = startRun(ctx, { seed: 3, starterId: 'noon_vigil' });
    for (let i = 0; i < 50; i++) {
      for (const id of rollOffers(run, ctx, 'elite', 3, ctx.rules.rewardSlack)) {
        const att = attunementNow(run, ctx, [...run.deck, id]);
        expect(shortfall(CONTENT.cards[id]!, att)).toBeLessThanOrEqual(ctx.rules.rewardSlack);
      }
    }
  });

  it('slack 0 offers only cards playable once drafted', () => {
    const c0 = { content: CONTENT, rules: rules({ rewardSlack: 0 }) };
    const run = startRun(c0, { seed: 4, starterId: 'dawn_gloam' });
    for (let i = 0; i < 50; i++) {
      for (const id of rollOffers(run, c0, 'boss', 3, 0)) expect(shortfall(CONTENT.cards[id]!, attunementNow(run, c0, [...run.deck, id]))).toBe(0);
    }
  });

  it('reward offers stay inside the run\'s Hours and are playable when taken', () => {
    for (const st of CONTENT.starters) {
      const run = startRun(ctx, { seed: 11, starterId: st.id });
      for (let i = 0; i < 30; i++) {
        for (const id of rollOffers(run, ctx, 'fight', 3, ctx.rules.rewardSlack, { in: runHours(run, ctx) })) {
          const c = CONTENT.cards[id]!;
          expect(c.colors.every((x) => st.colors.includes(x))).toBe(true);
          expect(shortfall(c, attunementNow(run, ctx, [...run.deck, id]))).toBe(0);
        }
      }
    }
  });

  it('starts a run on the act map, choosing a first-floor fight', () => {
    const run = startRun(ctx, { seed: 9, starterId: 'gloam_midnight' });
    expect(run.phase).toBe('path');
    expect(run.deck).toHaveLength(10);
    const firsts = mapChoices(run);
    expect(firsts.length).toBeGreaterThanOrEqual(2);
    for (const id of firsts) expect(run.map.nodes[id]!.type).toBe('fight');
    stepRun(run, ctx, { type: 'move', node: firsts[0]! });
    expect(run.phase).toBe('combat');
    expect(run.nodeIndex).toBe(0);
  });

  it('rejects actions in the wrong phase and unreachable rooms', () => {
    const run = startRun(ctx, { seed: 9, starterId: 'gloam_midnight' });
    expect(() => stepRun(run, ctx, { type: 'rest' })).toThrow();
    const far = run.map.nodes.find((n) => n.floor === 3)!;
    expect(() => stepRun(run, ctx, { type: 'move', node: far.id })).toThrow();
  });

  it('builds maps that obey the layout rules', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const run = startRun(ctx, { seed, starterId: 'gloam_midnight' });
      const { nodes, boss } = run.map;
      const byId = (id: number) => nodes[id]!;
      expect(byId(boss).type).toBe('boss');
      for (const n of nodes) {
        if (n.type === 'boss') continue;
        expect(n.next.length).toBeGreaterThan(0);
        for (const t of n.next) expect(byId(t).floor).toBe(n.floor + 1);
        if (n.floor === 0) expect(n.type).toBe('fight');
        if (n.floor === MAP_FLOORS - 1) expect(n.type).toBe('rest');
        if (n.floor < 4) expect(['elite', 'rest']).not.toContain(n.type);
        if (['elite', 'shop', 'rest'].includes(n.type) && n.floor < MAP_FLOORS - 2)
          for (const t of n.next) expect(byId(t).type === n.type && n.floor !== MAP_FLOORS - 2).toBe(false);
      }
      // every room is reachable from floor 0
      const seen = new Set(nodes.filter((n) => n.floor === 0).map((n) => n.id));
      for (const n of nodes) if (seen.has(n.id)) for (const t of n.next) seen.add(t);
      expect(seen.size).toBe(nodes.length);
    }
  });

  it('keeps paths from crossing and fills the fixed rows', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const { nodes } = generateMap({ rng: deriveSeed(seed, 7) });
      const real = nodes.filter((n) => n.type !== 'boss');
      for (const a of real)
        for (const b of real)
          if (a.floor === b.floor && a.col < b.col)
            for (const ta of a.next) for (const tb of b.next) expect(nodes[ta]!.col <= nodes[tb]!.col).toBe(true);
      for (const n of real) {
        if (n.floor === 7) expect(n.type).toBe('cache');
        if (n.floor === MAP_FLOORS - 2) expect(n.type).not.toBe('rest');
      }
    }
  });

  it('mostly gives forks rooms of different kinds', () => {
    let pairs = 0;
    let same = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const { nodes } = generateMap({ rng: deriveSeed(seed, 7) });
      for (const n of nodes) {
        // Forks into the fixed cache and Hearth rows are always alike.
        if (n.type === 'boss' || n.floor + 1 === 7 || n.floor + 1 >= MAP_FLOORS - 1) continue;
        for (let i = 0; i < n.next.length; i++)
          for (let j = i + 1; j < n.next.length; j++) {
            pairs++;
            if (nodes[n.next[i]!]!.type === nodes[n.next[j]!]!.type) same++;
          }
      }
    }
    expect(same / pairs).toBeLessThan(0.02);
  });

  it('puts a Peddler, two Dreads and a Hearth past the opening floors of every map', () => {
    for (let seed = 1; seed <= 2000; seed++) {
      const { nodes } = generateMap({ rng: deriveSeed(seed, 7) });
      const band = nodes.filter((n) => n.floor >= 4 && n.floor <= MAP_FLOORS - 2);
      expect(band.filter((n) => n.type === 'shop').length).toBeGreaterThanOrEqual(1);
      expect(band.filter((n) => n.type === 'elite').length).toBeGreaterThanOrEqual(2);
      expect(band.filter((n) => n.type === 'rest' && n.floor <= MAP_FLOORS - 3).length).toBeGreaterThanOrEqual(1);
      // No route has more than 3 rooms of one kind in a row.
      const runLen = new Map<number, number>();
      for (const n of nodes) {
        const ps = nodes.filter((p) => p.next.includes(n.id) && p.type === n.type);
        const len = 1 + Math.max(0, ...ps.map((p) => runLen.get(p.id)!));
        runLen.set(n.id, len);
        expect(len).toBeLessThanOrEqual(3);
      }
      for (const n of nodes)
        if (['elite', 'shop', 'rest'].includes(n.type)) for (const t of n.next) expect(nodes[t]!.type).not.toBe(n.type);
    }
  });

  it('seeds each act map from the run seed alone', () => {
    const shape = (m: ActMap) => m.nodes.map((n) => [n.floor, n.col, n.type, n.next]);
    const a = startRun(ctx, { seed: 42, starterId: 'noon_vigil' });
    const b = startRun(ctx, { seed: 42, starterId: 'gloam_midnight' });
    expect(shape(a.map)).toEqual(shape(b.map));
    expect(shape(a.map)).toEqual(shape(generateMap({ rng: deriveSeed(42, 101) })));
    expect(shape(generateMap({ rng: deriveSeed(42, 102) }))).not.toEqual(shape(a.map));
  });

  it('plays a full run to the end deterministically', () => {
    const a = playRun(ctx, 77, 'noon_vigil', STRATEGIES.balanced!);
    const b = playRun(ctx, 77, 'noon_vigil', STRATEGIES.balanced!);
    expect(a).toEqual(b);
    expect(a.floor).toBeGreaterThan(0);
  });
});

describe('rng', () => {
  it('is deterministic per seed and differs across seeds', () => {
    const r1 = { rng: 5 };
    const r2 = { rng: 5 };
    const xs = [next(r1), next(r1), next(r1)];
    expect([next(r2), next(r2), next(r2)]).toEqual(xs);
    expect(deriveSeed(1, 2)).not.toBe(deriveSeed(1, 3));
  });
});
