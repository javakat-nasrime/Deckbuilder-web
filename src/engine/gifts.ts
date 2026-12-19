/**
 * Major-Hour gifts (crystal mana prototype, rules.majorGift): a passive the
 * run's major Hour grants in every fight. Effects resolve as the player's.
 */
import type { ColorId, Effect } from './types.js';

export interface Gift {
  name: string;
  text: string;
  /** Once, when the fight starts (before the first draw). */
  fight?: Effect[];
  /** At the start of each of your turns, after Block resets. */
  turn?: Effect[];
}

export const GIFTS: Record<ColorId, Gift> = {
  dawn: { name: 'First Light', text: 'Start each fight with a 2-power Wisp.', fight: [{ type: 'summon', power: 2 }] },
  noon: { name: 'High Sun', text: 'Each turn, apply 1 Exposed to the front enemy.', turn: [{ type: 'status', status: 'exposed', stacks: 1, target: 'front' }] },
  gloam: { name: 'Long Shadow', text: 'Start each fight: apply 6 Wither to all enemies.', fight: [{ type: 'status', status: 'wither', stacks: 6, target: 'allFoes' }] },
  midnight: { name: 'Still Hour', text: 'Start each fight: Stall the front enemy. Draw 1 card.', fight: [{ type: 'stall', target: 'front' }, { type: 'draw', n: 1 }] },
  vigil: { name: 'Watchfire', text: 'Gain 5 Block at the start of each turn.', turn: [{ type: 'block', amount: 5 }] },
};

/** Crowned Hour (boss keepsake): the stronger version of each gift. */
export const CROWNED_GIFTS: Record<ColorId, Gift> = {
  dawn: { name: 'First Light', text: 'Start each fight with a 4-power Wisp.', fight: [{ type: 'summon', power: 4 }] },
  noon: { name: 'High Sun', text: 'Each turn, apply 1 Exposed to all enemies.', turn: [{ type: 'status', status: 'exposed', stacks: 1, target: 'allFoes' }] },
  gloam: { name: 'Long Shadow', text: 'Start each fight: apply 10 Wither to all enemies.', fight: [{ type: 'status', status: 'wither', stacks: 10, target: 'allFoes' }] },
  midnight: { name: 'Still Hour', text: 'Start each fight: Stall the front enemy. Draw 2 cards.', fight: [{ type: 'stall', target: 'front' }, { type: 'draw', n: 2 }] },
  vigil: { name: 'Watchfire', text: 'Gain 8 Block at the start of each turn.', turn: [{ type: 'block', amount: 8 }] },
};

export function giftOf(hour: ColorId | undefined, crowned = false): Gift | undefined {
  if (!hour) return undefined;
  return (crowned ? CROWNED_GIFTS : GIFTS)[hour];
}
