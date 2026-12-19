/**
 * Mana Lab: mana models as plug-ins.
 *
 * Every model answers the same three questions about the same real cards:
 * what resources does a turn start with (setup), can this card be played now
 * (check), and what is left after playing it (play). The Hand chapter, the
 * hand solver and the Numbers chapter all go through this interface, so a new
 * proposal is one more entry in MODELS.
 */
import { weightedPips } from "../src/engine/attunement.js";
import { cardPips } from "../src/engine/content.js";
import type { CardDef, ColorMap } from "../src/engine/types.js";

export type Rng = () => number;
export const rng = (seed: number): Rng => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export type Stage = 1 | 2 | 3;
export interface TurnState {
  energy: number;
  /** Threshold models: Attunement per Hour (checked, never spent). */
  att?: ColorMap;
  /** Surge: temporary Attunement gained this turn. */
  surge?: ColorMap;
  /** Charge gained this turn (live design). */
  charge?: ColorMap;
  /** Colored-pool models: one entry per mana unit, its Hour. */
  pool?: string[];
  /** Lands: how many cards were drawn to find the sources. */
  note?: string;
}
export interface Verdict {
  ok: boolean;
  why?: "energy" | "color";
  text?: string;
}
export interface Model {
  id: string;
  name: string;
  /** One line under the model's name. */
  rule: string;
  gains: string;
  costs: string;
  setup(deck: CardDef[], stage: Stage, r: Rng): TurnState;
  check(s: TurnState, c: CardDef): Verdict;
  play(s: TurnState, c: CardDef): TurnState;
}

export const energyFor = (stage: Stage) => (stage === 1 ? 3 : 4);
const add = (m: ColorMap, k: string, v: number): ColorMap => ({
  ...m,
  [k]: (m[k] ?? 0) + v,
});

/** Split `n` units across Hours in proportion to `w` (largest remainder). */
export function apportion(w: ColorMap, n: number): ColorMap {
  const tot = Object.values(w).reduce<number>((a, b) => a + (b ?? 0), 0) || 1;
  const rows = Object.entries(w).map(([k, v]) => ({
    k,
    exact: ((v ?? 0) * n) / tot,
  }));
  const out: ColorMap = {};
  let left = n;
  for (const r of rows) {
    out[r.k] = Math.floor(r.exact);
    left -= out[r.k]!;
  }
  rows.sort((a, b) => (b.exact % 1) - (a.exact % 1));
  for (let i = 0; left > 0 && rows.length; i++, left--)
    out[rows[i % rows.length]!.k]! += 1;
  return out;
}

/** Hour weight of a deck: cards per Hour (gold counts half to each). */
export function hourShare(deck: CardDef[]): ColorMap {
  let m: ColorMap = {};
  for (const c of deck)
    for (const h of c.colors) m = add(m, h, 1 / c.colors.length);
  return m;
}

/** Colored-mana models: the card's printed pips become pips it must pay (min 1, max its cost). */
export function pipCost(c: CardDef): ColorMap {
  if (!c.colors.length || c.cost === 0) return {};
  const p = cardPips(c);
  const out: ColorMap = {};
  let room = c.cost;
  for (const h of c.colors) {
    const v = Math.min(room, Math.max(1, p[h] ?? 0));
    if (v > 0) out[h] = v;
    room -= v;
  }
  return out;
}

const hourName = (h: string) => h[0]!.toUpperCase() + h.slice(1);

function gateCheck(att: ColorMap, c: CardDef): Verdict {
  for (const [h, need] of Object.entries(c.req)) {
    const have = att[h] ?? 0;
    if (have < (need ?? 0))
      return {
        ok: false,
        why: "color",
        text: `Needs ${hourName(h)} ${need}, have ${have}`,
      };
  }
  return { ok: true };
}

function poolCheck(pool: string[], c: CardDef): Verdict {
  if (c.cost > pool.length)
    return {
      ok: false,
      why: "energy",
      text: `Costs ${c.cost}, ${pool.length} left`,
    };
  for (const [h, n] of Object.entries(pipCost(c))) {
    const have = pool.filter((x) => x === h).length;
    if (have < (n ?? 0))
      return {
        ok: false,
        why: "color",
        text: `Needs ${n} ${hourName(h)}, have ${have}`,
      };
  }
  return { ok: true };
}

function poolPay(pool: string[], c: CardDef): string[] {
  const left = [...pool];
  for (const [h, n] of Object.entries(pipCost(c)))
    for (let i = 0; i < (n ?? 0); i++) left.splice(left.indexOf(h), 1);
  let generic =
    c.cost -
    Object.values(pipCost(c)).reduce<number>((a, b) => a + (b ?? 0), 0);
  // Pay generic with the Hour you hold most of, keeping scarce colors.
  while (generic-- > 0 && left.length) {
    const counts = new Map<string, number>();
    for (const x of left) counts.set(x, (counts.get(x) ?? 0) + 1);
    const most = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]![0];
    left.splice(left.indexOf(most), 1);
  }
  return left;
}

/** Run-level points for the original Attunement proposal: 3 at start, 6 by act 2, 9 by act 3. */
export const surgePoints = (stage: Stage) => [3, 6, 9][stage - 1]!;


/** Wheel with fallback: any colored pip may be paid with 2 mana of any Hour. */
function fbShort(pool: string[], c: CardDef): number {
  let d = 0;
  for (const [h, n] of Object.entries(pipCost(c))) d += Math.max(0, (n ?? 0) - pool.filter((x) => x === h).length);
  return d;
}
function fbCheck(pool: string[], c: CardDef): Verdict {
  const d = fbShort(pool, c);
  const need = c.cost + d;
  if (need > pool.length) return { ok: false, why: d ? 'color' : 'energy', text: d ? `Costs ${need} with off-color pips, ${pool.length} left` : `Costs ${c.cost}, ${pool.length} left` };
  return { ok: true, text: d ? `Off-color: costs ${need}` : undefined };
}
function fbPay(pool: string[], c: CardDef): string[] {
  const left = [...pool];
  let extra = 0;
  for (const [h, n] of Object.entries(pipCost(c)))
    for (let i = 0; i < (n ?? 0); i++) {
      const k = left.indexOf(h);
      if (k >= 0) left.splice(k, 1);
      else extra += 2;
    }
  let generic = c.cost - Object.values(pipCost(c)).reduce<number>((a, b) => a + (b ?? 0), 0) + extra;
  while (generic-- > 0 && left.length) {
    const counts = new Map<string, number>();
    for (const x of left) counts.set(x, (counts.get(x) ?? 0) + 1);
    const most = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]![0];
    left.splice(left.indexOf(most), 1);
  }
  return left;
}

export const MODELS: Model[] = [
  {
    id: "live",
    name: "Live: Attunement from cards",
    rule: "Energy pays. Each card prints pips; your deck’s pips per Hour are a gate a card must meet. Playing a card gives Charge for riders.",
    gains: "Building your deck is building your mana. No source cards to draw.",
    costs:
      "Early rewards can be locked unless offers are filtered. Color stops mattering once a gate is met.",
    setup: (deck, stage) => ({
      energy: energyFor(stage),
      att: weightedPips(deck),
      charge: {},
    }),
    check(s, c) {
      if (c.cost > s.energy)
        return {
          ok: false,
          why: "energy",
          text: `Costs ${c.cost}, ${s.energy} left`,
        };
      return gateCheck(s.att!, c);
    },
    play: (s, c) => ({
      ...s,
      energy: s.energy - c.cost,
      charge: c.colors.reduce((m, h) => add(m, h, 1), s.charge!),
    }),
  },
  {
    id: "surge",
    name: "Attunement + Surge",
    rule: "Energy pays. Attunement points come from Shrines (3 at start, about 9 by act 3). Each card played adds +1 Attunement in its Hour this turn.",
    gains:
      "Sequencing cheap cards switches on expensive ones. Splashing is cheap.",
    costs:
      "Shrine luck decides your run. Surge-dependent cards are dead without enablers.",
    setup: (deck, stage) => ({
      energy: energyFor(stage),
      att: apportion(hourShare(deck), surgePoints(stage)),
      surge: {},
    }),
    check(s, c) {
      if (c.cost > s.energy)
        return {
          ok: false,
          why: "energy",
          text: `Costs ${c.cost}, ${s.energy} left`,
        };
      const tot: ColorMap = { ...s.att };
      for (const [h, v] of Object.entries(s.surge!))
        tot[h] = (tot[h] ?? 0) + (v ?? 0);
      return gateCheck(tot, c);
    },
    play: (s, c) => ({
      ...s,
      energy: s.energy - c.cost,
      surge: c.colors.reduce((m, h) => add(m, h, 1), s.surge!),
    }),
  },
  {
    id: "wheel",
    name: "Colored Energy wheel",
    rule: "Each turn’s Energy is a fixed set of colored crystals, slotted to match your deck. Cards pay colored pips.",
    gains:
      "Same pool every turn: no luck. Color is spent and fought over each turn.",
    costs:
      "Hard ceiling on colors: 3–4 crystals cannot carry 4–5 Hours. Off-color double pips are dead forever.",
    setup: (deck, stage) => {
      const per = apportion(hourShare(deck), energyFor(stage));
      return {
        energy: energyFor(stage),
        pool: Object.entries(per).flatMap(([h, n]) => Array(n ?? 0).fill(h)),
      };
    },
    check: (s, c) => poolCheck(s.pool!, c),
    play: (s, c) => {
      const pool = poolPay(s.pool!, c);
      return { ...s, pool, energy: pool.length };
    },
  },
  {
    id: "wheel2",
    name: "Wheel + 2-for-1 fallback",
    rule: "Crystal wheel, but any colored pip you lack can be paid with 2 crystals of any Hour.",
    gains: "Color is still spent each turn, but an off-color card is expensive, never dead. Splashing and five Hours become possible.",
    costs: "Fixing matters less, and off-color cards need careful costing so splashing is not free.",
    setup: (deck, stage) => {
      const per = apportion(hourShare(deck), energyFor(stage));
      return { energy: energyFor(stage), pool: Object.entries(per).flatMap(([h, n]) => Array(n ?? 0).fill(h)) };
    },
    check: (s, c) => fbCheck(s.pool!, c),
    play: (s, c) => {
      const pool = fbPay(s.pool!, c);
      return { ...s, pool, energy: pool.length };
    },
  },
  {
    id: "lands",
    name: "Source cards (land-style)",
    rule: "Sources are cards in your deck, 4 in every 10. Play one a turn; each makes 1 mana of its Hour. Shown at turn 3.",
    gains:
      "Familiar. Deck ratios are a real decision. Mono decks are rewarded for free.",
    costs:
      "Too few or wrong-colored sources ruin whole fights. Sources dilute the deck and fight card removal.",
    setup: (deck, _stage, r) => {
      const share = hourShare(deck);
      const nSrc = Math.round(deck.length * 0.67); // 40% of the combined deck
      const per = apportion(share, nSrc);
      const srcs = Object.entries(per).flatMap(
        ([h, n]) => Array(n ?? 0).fill(h) as string[],
      );
      const total = deck.length + srcs.length;
      // Cards seen by turn 3: opening 5 + 2 draws a turn.
      const seen = 9;
      const order = [...Array(total).keys()]
        .sort(() => r() - 0.5)
        .slice(0, seen);
      const drawn = order.filter((i) => i < srcs.length).map((i) => srcs[i]!);
      const pool = drawn.slice(0, 3);
      return {
        energy: pool.length,
        pool,
        note: `Drew ${drawn.length} source${drawn.length === 1 ? "" : "s"} in ${seen} cards; ${pool.length} in play.`,
      };
    },
    check: (s, c) => poolCheck(s.pool!, c),
    play: (s, c) => {
      const pool = poolPay(s.pool!, c);
      return { ...s, pool, energy: pool.length };
    },
  },
  {
    id: "dice",
    name: "Rolled mana (dice)",
    rule: "Each turn roll one die per Energy. Faces match your deck’s Hours. Reroll one die once a turn.",
    gains:
      "A fresh puzzle each turn. Reroll and fixing effects are rich design space.",
    costs: "Bad rolls strand cards. Splash colors rarely show up when needed.",
    setup: (deck, stage, r) => {
      const share = hourShare(deck);
      const hs = Object.keys(share);
      const tot = Object.values(share).reduce<number>(
        (a, b) => a + (b ?? 0),
        0,
      );
      const roll = () => {
        let x = r() * tot;
        for (const h of hs) if ((x -= share[h] ?? 0) < 0) return h;
        return hs[hs.length - 1]!;
      };
      const pool = Array.from({ length: energyFor(stage) }, roll);
      return { energy: pool.length, pool };
    },
    check: (s, c) => poolCheck(s.pool!, c),
    play: (s, c) => {
      const pool = poolPay(s.pool!, c);
      return { ...s, pool, energy: pool.length };
    },
  },
];

export interface Solve {
  /** Most cards playable in one turn. */
  cards: number;
  /** Most Energy spendable in one turn. */
  spent: number;
  /** Energy spendable if color did not matter. */
  ideal: number;
  /** Cards affordable on Energy alone that no order of play can cast. */
  stranded: string[];
  /** Cards no order can cast for any reason. */
  dead: string[];
}

/** Try every order of play (5 cards = 120 orders) and report the best turn. */
export function solve(m: Model, start: TurnState, hand: CardDef[]): Solve {
  let bestCards = 0;
  let bestSpent = 0;
  const castable = new Set<number>();
  const budget = start.pool ? start.pool.length : start.energy;
  const go = (s: TurnState, used: number[], spent: number) => {
    bestCards = Math.max(bestCards, used.length);
    bestSpent = Math.max(bestSpent, spent);
    hand.forEach((c, i) => {
      if (used.includes(i) || !m.check(s, c).ok) return;
      castable.add(i);
      go(m.play(s, c), [...used, i], spent + c.cost);
    });
  };
  go(start, [], 0);
  // Ideal spend: best subset by cost alone.
  let ideal = 0;
  for (let mask = 0; mask < 1 << hand.length; mask++) {
    let t = 0;
    hand.forEach((c, i) => mask & (1 << i) && (t += c.cost));
    if (t <= budget && t > ideal) ideal = t;
  }
  const stranded: string[] = [];
  const dead: string[] = [];
  hand.forEach((c, i) => {
    if (castable.has(i)) return;
    dead.push(c.id);
    if (c.cost <= budget) stranded.push(c.id);
  });
  return {
    cards: bestCards,
    spent: Math.min(bestSpent, ideal),
    ideal,
    stranded,
    dead,
  };
}
