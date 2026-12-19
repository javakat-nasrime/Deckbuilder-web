import { CONTENT } from '../src/content/index.js';
import { createCombat } from '../src/engine/combat.js';
import type { Content } from '../src/engine/content.js';
import { DEFAULT_RULES, type Ctx, type Rules } from '../src/engine/rules.js';
import type { CardDef, ColorMap, CombatState, EnemyDef } from '../src/engine/types.js';

const dummy = (id: string, extra: Partial<EnemyDef> = {}): EnemyDef => ({
  id,
  name: id,
  tier: 'normal',
  hp: [100, 100],
  pattern: 'cycle',
  moves: [{ id: 'hit', name: 'Hit', effects: [{ type: 'damage', amount: 10 }] }],
  ...extra,
});

export const TEST_CONTENT: Content = {
  ...CONTENT,
  enemies: {
    ...CONTENT.enemies,
    dummy: dummy('dummy'),
    dummy_aoe: dummy('dummy_aoe', { moves: [{ id: 'aoe', name: 'AoE', effects: [{ type: 'damage', amount: 3, target: 'allFoes' }] }] }),
    dummy_elite: dummy('dummy_elite', { tier: 'elite' }),
    dummy_idle: dummy('dummy_idle', { moves: [{ id: 'wait', name: 'Wait', effects: [{ type: 'block', amount: 0 }] }] }),
  },
};

export function ctxWith(rules: Partial<Rules> = {}, content: Content = TEST_CONTENT): Ctx {
  return { content, rules: { ...DEFAULT_RULES, ...rules } };
}

/**
 * A combat where the hand is exactly `hand` (card ids), the draw pile is
 * `draw` (last = top), and Attunement is as given.
 */
export function setup(
  ctx: Ctx,
  opts: { hand: string[]; draw?: string[]; enemies?: string[]; attunement?: ColorMap; energy?: number; hp?: number },
): CombatState {
  const s = createCombat(ctx, {
    deck: [],
    hp: opts.hp ?? 50,
    maxHp: 80,
    maxEnergy: opts.energy ?? 3,
    attunement: opts.attunement ?? {},
    enemies: opts.enemies ?? ['dummy'],
    seed: 42,
  });
  s.hand = opts.hand.map((defId) => ({ uid: s.nextUid++, defId }));
  s.drawPile = (opts.draw ?? []).map((defId) => ({ uid: s.nextUid++, defId }));
  s.energy = opts.energy ?? 3;
  return s;
}

export const uidOf = (s: CombatState, defId: string): number => {
  const c = s.hand.find((h) => h.defId === defId);
  if (!c) throw new Error(`${defId} not in hand`);
  return c.uid;
};

export const enemy = (s: CombatState, i = 0) => {
  const e = s.enemies[i];
  if (!e) throw new Error('no enemy');
  return e;
};

export function addCard(content: Content, card: CardDef): Content {
  return { ...content, cards: { ...content.cards, [card.id]: card } };
}
