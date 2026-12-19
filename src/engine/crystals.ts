/**
 * Crystal mana (rules.mana 'wheel'): a prototype alternative to the Attunement
 * gate. Each turn the player gets `maxEnergy` crystals coloured by the deck's
 * Hours. A card pays its printed pips (at least 1, at most its cost) in its
 * Hours, the rest in any crystal. A pip with no crystal of its Hour can be paid
 * with 2 crystals of any Hour, so no card is ever dead, only dearer.
 */
import { cardPips } from './content.js';
import type { CardDef, ColorId, ColorMap } from './types.js';

/** Crystal from Energy effects; pays any pip. */
export const ANY: ColorId = 'any';

/** Hour weights of a deck: each card splits 1 between its Hours. Colorless cards count for nothing. */
export function wheelWeights(defs: readonly CardDef[]): ColorMap {
  const out: ColorMap = {};
  for (const d of defs) for (const c of d.colors) out[c] = (out[c] ?? 0) + 1 / d.colors.length;
  return out;
}

/** Largest-remainder split of n slots by weight; ties go to the first key. */
function apportion(w: ColorMap, n: number): ColorMap {
  const keys = Object.keys(w).sort();
  const tot = keys.reduce((a, k) => a + (w[k] ?? 0), 0);
  const out: ColorMap = {};
  if (!tot) return out;
  const exact = keys.map((k) => ({ k, x: ((w[k] ?? 0) * n) / tot }));
  let left = n;
  for (const e of exact) {
    out[e.k] = Math.floor(e.x + 1e-9);
    left -= out[e.k]!;
  }
  exact.sort((a, b) => b.x - Math.floor(b.x + 1e-9) - (a.x - Math.floor(a.x + 1e-9)));
  for (let i = 0; i < left; i++) out[exact[i % exact.length]!.k]! += 1;
  return out;
}

/**
 * This turn's crystals. Uses the cumulative split over turns so an Hour that
 * deserves 1.5 crystals gets 1 and 2 on alternate turns.
 */
export function crystalsForTurn(w: ColorMap, n: number, turn: number): ColorId[] {
  if (!Object.keys(w).length) return Array.from({ length: n }, () => ANY);
  const now = apportion(w, n * turn);
  const before = apportion(w, n * (turn - 1));
  const out: ColorId[] = [];
  for (const k of Object.keys(now).sort()) for (let i = 0; i < (now[k] ?? 0) - (before[k] ?? 0); i++) out.push(k);
  return out;
}

/** Fixed crystals for a major and minor Hour: major, major, minor, minor, major, minor, ... */
export function majorCrystals(major: ColorId, minor: ColorId | undefined, n: number): ColorId[] {
  const pattern = [major, major, minor ?? major, minor ?? major];
  return Array.from({ length: n }, (_, i) => (i < 4 ? pattern[i]! : i % 2 === 0 ? major : (minor ?? major)));
}

/** Pips a card must pay in its Hours: its printed pips, at least 1, at most its cost. */
export function crystalPips(c: CardDef, minPip = 1): ColorMap {
  if (!c.colors.length || c.cost <= 0) return {};
  const p = cardPips(c);
  const out: ColorMap = {};
  let room = c.cost;
  for (const h of c.colors) {
    const v = Math.min(room, Math.max(minPip, p[h] ?? 0));
    if (v > 0) out[h] = v;
    room -= v;
  }
  return out;
}

const count = (pool: readonly ColorId[], h: ColorId) => pool.reduce((a, x) => a + (x === h ? 1 : 0), 0);

/** Pips the pool can't pay in colour (after ANY crystals), each costing 1 extra. */
export function offColorPips(pool: readonly ColorId[], c: CardDef, minPip = 1): number {
  let any = count(pool, ANY);
  let d = 0;
  for (const [h, n] of Object.entries(crystalPips(c, minPip))) {
    let miss = Math.max(0, (n ?? 0) - count(pool, h));
    const use = Math.min(any, miss);
    any -= use;
    miss -= use;
    d += miss;
  }
  return d;
}

/** Crystals the card costs right now: its cost plus 1 per off-colour pip. */
export function crystalCost(pool: readonly ColorId[], c: CardDef, minPip = 1): number {
  return Math.max(0, c.cost) + offColorPips(pool, c, minPip);
}

/** Pay for `c` from `pool`; returns the crystals left. Throws if it can't pay. */
export function payCrystals(pool: readonly ColorId[], c: CardDef, minPip = 1): ColorId[] {
  const need = crystalCost(pool, c, minPip);
  if (need > pool.length) throw new Error(`cannot pay ${c.id}: needs ${need}, has ${pool.length}`);
  const left = [...pool];
  const take = (h: ColorId) => left.splice(left.indexOf(h), 1);
  let rest = need;
  const missing: number[] = [];
  for (const [h, n] of Object.entries(crystalPips(c, minPip))) {
    let m = n ?? 0;
    while (m > 0 && left.includes(h)) take(h), m--, rest--;
    missing.push(m);
  }
  for (let m of missing) while (m > 0 && left.includes(ANY)) take(ANY), m--, rest--;
  // Everything else is generic: spend the Hour you hold most of, ANY last.
  while (rest-- > 0) {
    let best: ColorId = ANY;
    let bestN = -1;
    for (const h of new Set(left)) {
      if (h === ANY) continue;
      const k = count(left, h);
      if (k > bestN) (best = h), (bestN = k);
    }
    take(best);
  }
  return left;
}
