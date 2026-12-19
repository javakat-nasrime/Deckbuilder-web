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
