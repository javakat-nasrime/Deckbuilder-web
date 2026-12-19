import { cardPips, getCard, type Content } from './content.js';
import type { Rules } from './rules.js';
import type { CardDef, ColorMap } from './types.js';

function add(m: ColorMap, c: string, v: number) {
  m[c] = (m[c] ?? 0) + v;
}

export interface AttunementHistory {
  /** Running maximum of weighted pips (read by `highwater`). */
  highWater?: ColorMap;
  /** Per-color card count of the starting deck (subtracted by `raw`). */
  baseline?: ColorMap;
}

/**
 * Attunement per color for a deck, under the active formula.
 * Use `nextHighWater` to update the high-water mark after deck changes.
 */
export function computeAttunement(deck: readonly string[], content: Content, rules: Rules, hist: AttunementHistory = {}): ColorMap {
  const highWater = hist.highWater ?? {};
  const defs = deck.map((id) => getCard(content, id));
  switch (rules.attunement) {
    case 'weighted':
      return weightedPips(defs);
    case 'highwater': {
      const cur = weightedPips(defs);
      const out: ColorMap = { ...highWater };
      for (const [c, v] of Object.entries(cur)) out[c] = Math.max(out[c] ?? 0, v ?? 0);
      return out;
    }
    case 'raw': {
      const out = colorCounts(defs);
      for (const [c, v] of Object.entries(hist.baseline ?? {})) out[c] = Math.max(0, (out[c] ?? 0) - (v ?? 0));
      return out;
    }
    case 'share': {
      const counts = weightedPips(defs);
      const denom = Math.max(defs.length, rules.shareMinDeck);
      const out: ColorMap = {};
      for (const [c, n] of Object.entries(counts)) out[c] = Math.round((rules.shareScale * (n ?? 0)) / denom);
      return out;
    }
  }
}

export function colorCounts(defs: readonly CardDef[]): ColorMap {
  const out: ColorMap = {};
  for (const d of defs) for (const c of d.colors) add(out, c, 1);
  return out;
}

export function weightedPips(defs: readonly CardDef[]): ColorMap {
  const out: ColorMap = {};
  for (const d of defs) for (const [c, v] of Object.entries(cardPips(d))) add(out, c, v ?? 0);
  return out;
}

/** The new high-water mark after a deck change (weighted pips, never lower). */
export function nextHighWater(deck: readonly string[], content: Content, prev: ColorMap): ColorMap {
  const cur = weightedPips(deck.map((id) => getCard(content, id)));
  const out: ColorMap = { ...prev };
  for (const [c, v] of Object.entries(cur)) out[c] = Math.max(out[c] ?? 0, v ?? 0);
  return out;
}

/** Total Attunement shortfall to play `card` with `att`. 0 = playable. */
export function shortfall(card: CardDef, att: ColorMap): number {
  let s = 0;
  for (const [c, need] of Object.entries(card.req)) s += Math.max(0, (need ?? 0) - (att[c] ?? 0));
  return s;
}

export function meetsGate(card: CardDef, att: ColorMap): boolean {
  return shortfall(card, att) === 0;
}
