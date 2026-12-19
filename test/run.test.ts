import { describe, expect, it } from 'vitest';
import { CONTENT } from '../src/content/index.js';
import { computeAttunement, nextHighWater, shortfall } from '../src/engine/attunement.js';
import { validateContent } from '../src/engine/content.js';
import { DEFAULT_RULES, type Rules } from '../src/engine/rules.js';
import { attunementNow, rollOffers, runHours, startRun, stepRun } from '../src/engine/run.js';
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

  it('starts a run in the first combat with the starter deck', () => {
    const run = startRun(ctx, { seed: 9, starterId: 'gloam_midnight' });
    expect(run.phase).toBe('combat');
    expect(run.deck).toHaveLength(10);
    expect(run.nodes).toHaveLength(15);
    expect(run.nodes[14]).toBe('boss');
  });

  it('rejects actions in the wrong phase', () => {
    const run = startRun(ctx, { seed: 9, starterId: 'gloam_midnight' });
    expect(() => stepRun(run, ctx, { type: 'rest' })).toThrow();
  });

  it('offers doors in the middle of an act and keeps the act node set', () => {
    const run = startRun(ctx, { seed: 9, starterId: 'gloam_midnight' });
    run.nodeIndex = 2;
    const before = [...run.nodes].sort();
    run.combat = null;
    run.phase = 'reward';
    run.rewardCards = [];
    stepRun(run, ctx, { type: 'pickCard', cardId: null });
    expect(run.phase).toBe('path');
    const doors = run.doors!;
    expect(doors[0]).toBe(3);
    expect(doors.length).toBeGreaterThan(1);
    const types = doors.map((d) => run.nodes[d]);
    expect(new Set(types).size).toBe(types.length);
    const pickType = run.nodes[doors[doors.length - 1]!];
    stepRun(run, ctx, { type: 'door', index: doors.length - 1 });
    expect(run.nodes[3]).toBe(pickType);
    expect([...run.nodes].sort()).toEqual(before);
    expect(run.phase).not.toBe('path');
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
