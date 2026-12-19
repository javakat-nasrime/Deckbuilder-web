import type { CardDef, ChargeQuirk, ColorId, ColorMap, Effect, EnemyDef, StatusId, TargetSpec } from './types.js';

export interface ColorDef {
  id: ColorId;
  name: string;
  /** One-line fantasy, for UI and card-writing reference. */
  fantasy: string;
  /** Mechanics the color owns. */
  owns: string[];
  /** UI hue. */
  hex: string;
  /** The color's Charge rule. */
  quirk: ChargeQuirk;
}

export interface StarterDeck {
  id: string;
  name: string;
  colors: [ColorId, ColorId];
  cards: string[];
}

export interface Encounter {
  id: string;
  act: 1 | 2 | 3;
  tier: 'normal' | 'elite' | 'boss';
  enemies: string[];
}

/** All game content, as data. The engine never imports content directly. */
export interface Content {
  colors: ColorDef[];
  cards: Record<string, CardDef>;
  enemies: Record<string, EnemyDef>;
  encounters: Encounter[];
  starters: StarterDeck[];
  /** Kindled (upgraded) cards by id (`${base}+`). Kept apart so pools never list them. */
  kindled?: Record<string, CardDef>;
}

const RARITY_PIPS = { basic: 0, common: 1, uncommon: 1, rare: 2 } as const;

/** Pips a card contributes to Attunement. */
export function cardPips(card: CardDef): ColorMap {
  if (card.pips) return card.pips;
  const out: ColorMap = {};
  const v = RARITY_PIPS[card.rarity];
  for (const c of card.colors) out[c] = v;
  return out;
}

export function isTargeted(card: CardDef): boolean {
  if (card.targeted !== undefined) return card.targeted;
  const walk = (effs: readonly Effect[]): boolean =>
    effs.some((e) => (e.type === 'if' ? walk(e.effects) : effectTarget(e) === 'target'));
  return walk(card.effects) || walk(card.charge?.effects ?? []);
}

/** Resolved target of an effect, or null for effects without one. */
export function effectTarget(e: Effect): TargetSpec | null {
  if (e.type === 'damage') return e.target ?? 'target';
  if (e.type === 'status') return e.target ?? (isSelfStatus(e.status) ? 'self' : 'target');
  if (e.type === 'stall') return e.target ?? 'target';
  return null;
}

/** Statuses that default to the source when no target is given. */
export function isSelfStatus(s: StatusId): boolean {
  return s === 'strength' || s === 'riposte' || s === 'ward' || s === 'wispGrowth' || s === 'regen' || s === 'bristle';
}

export function getCard(content: Content, id: string): CardDef {
  const c = content.cards[id] ?? content.kindled?.[id];
  if (!c) throw new Error(`unknown card ${id}`);
  return c;
}

export function getEnemy(content: Content, id: string): EnemyDef {
  const e = content.enemies[id];
  if (!e) throw new Error(`unknown enemy ${id}`);
  return e;
}

/** Validate content invariants. Returns a list of problems (empty = ok). */
export function validateContent(content: Content): string[] {
  const errs: string[] = [];
  const colorIds = new Set(content.colors.map((c) => c.id));
  for (const [id, card] of Object.entries(content.cards)) {
    if (card.id !== id) errs.push(`${id}: id mismatch`);
    for (const c of card.colors) if (!colorIds.has(c)) errs.push(`${id}: unknown color ${c}`);
    for (const c of Object.keys(card.req)) if (!card.colors.includes(c)) errs.push(`${id}: requires off-color ${c}`);
    if (card.charge && !card.colors.includes(card.charge.color)) errs.push(`${id}: Charge rider in off-color ${card.charge.color}`);
    if (card.rarity === 'basic' && Object.values(card.req).some((v) => (v ?? 0) > 0)) errs.push(`${id}: basic with requirement`);
    const nestedForesee = (effs: readonly Effect[], depth: number): boolean =>
      effs.some((e) => (e.type === 'foresee' && depth > 0) || (e.type === 'if' && nestedForesee(e.effects, depth + 1)));
    if (nestedForesee(card.effects, 0) || nestedForesee(card.charge?.effects ?? [], 0)) errs.push(`${id}: Foresee inside a condition is not supported`);
  }
  for (const [id, e] of Object.entries(content.enemies)) {
    if (e.id !== id) errs.push(`${id}: id mismatch`);
    if (e.moves.length === 0) errs.push(`${id}: no moves`);
  }
  for (const enc of content.encounters) for (const e of enc.enemies) if (!content.enemies[e]) errs.push(`${enc.id}: unknown enemy ${e}`);
  for (const s of content.starters) for (const c of s.cards) if (!content.cards[c]) errs.push(`${s.id}: unknown card ${c}`);
  return errs;
}
