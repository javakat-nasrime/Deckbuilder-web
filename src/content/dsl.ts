/** Small helpers that keep card and enemy tables short. */
import type { Condition, Effect, Scale, StatusId, TargetSpec } from '../engine/types.js';

export const dmg = (amount: number, o: { times?: number; target?: TargetSpec; scale?: Scale; pierce?: boolean } = {}): Effect => ({
  type: 'damage',
  amount,
  ...o,
});
export const aoe = (amount: number, times?: number): Effect => dmg(amount, times ? { target: 'allFoes', times } : { target: 'allFoes' });
export const blk = (amount: number, scale?: Scale): Effect => (scale ? { type: 'block', amount, scale } : { type: 'block', amount });
export const st = (status: StatusId, stacks: number, target?: TargetSpec): Effect =>
  target ? { type: 'status', status, stacks, target } : { type: 'status', status, stacks };
export const draw = (n: number): Effect => ({ type: 'draw', n });
export const energy = (n: number): Effect => ({ type: 'energy', n });
export const heal = (n: number): Effect => ({ type: 'heal', n });
export const summon = (power: number, grow?: number): Effect => (grow ? { type: 'summon', power, grow } : { type: 'summon', power });
export const growWisps = (n: number): Effect => ({ type: 'growWisps', n });
export const growLast = (n: number): Effect => ({ type: 'growLast', n });
export const foresee = (n: number): Effect => ({ type: 'foresee', n });
export const stall = (target?: TargetSpec): Effect => (target ? { type: 'stall', target } : { type: 'stall' });
export const charge = (color: string, n: number): Effect => ({ type: 'charge', color, n });
export const when = (cond: Condition, ...effects: Effect[]): Effect => ({ type: 'if', cond, effects });
export const streak = (n: number, ...effects: Effect[]) => when({ streak: n }, ...effects);
export const chorus = (n: number, ...effects: Effect[]) => when({ chorus: n }, ...effects);
export const ward = (): Effect => st('ward', 1);
export const riposte = (n: number): Effect => st('riposte', n);
export const wither = (n: number, target?: TargetSpec): Effect => st('wither', n, target);
export const exposed = (n: number, target?: TargetSpec): Effect => st('exposed', n, target);
