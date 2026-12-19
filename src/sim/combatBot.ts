/**
 * Greedy one-ply combat bot. For each legal action it simulates the action on
 * a copy of the state, scores the result, and plays the best action while it
 * beats ending the turn. It is not optimal; it is consistent, which is what a
 * balance comparison needs.
 */
import { aliveEnemies, incomingDamage, intentOf, costNow, isGated, isSteadfast, legalActions, step } from '../engine/combat.js';
import { getCard, getEnemy } from '../engine/content.js';
import type { Ctx } from '../engine/rules.js';
import type { CardInstance, CombatAction, CombatState, Fighter } from '../engine/types.js';

const cloneFighter = <T extends Fighter>(f: T): T => ({ ...f, status: { ...f.status } });

/** Hand-written clone: several times faster than structuredClone here. */
export function cloneCombat(s: CombatState): CombatState {
  return {
    ...s,
    player: cloneFighter(s.player),
    wisps: s.wisps.map((w) => ({ ...w })),
    attunement: s.attunement,
    charge: { ...s.charge },
    drawPile: s.drawPile.slice(),
    hand: s.hand.slice(),
    discardPile: s.discardPile.slice(),
    fadedPile: s.fadedPile.slice(),
    enemies: s.enemies.map(cloneFighter),
    pending: s.pending ? { ...s.pending, cards: s.pending.cards.slice() } : null,
    colorsPlayedThisTurn: s.colorsPlayedThisTurn.slice(),
    stats: { ...s.stats },
    logEnabled: false,
    log: s.log,
  };
}

/** Foresee policy: discard gated and weak cards, put the best on top. */
export function foreseeChoice(s: CombatState, ctx: Ctx): CombatAction {
  const p = s.pending;
  if (!p) throw new Error('no pending Foresee');
  const discard: number[] = [];
  const keep: CardInstance[] = [];
  for (const c of p.cards) {
    const def = getCard(ctx.content, c.defId);
    if (isGated(s, ctx, c) || def.rating <= 2) discard.push(c.uid);
    else keep.push(c);
  }
  keep.sort((a, b) => getCard(ctx.content, b.defId).rating - getCard(ctx.content, a.defId).rating);
  return { type: 'foresee', discard, top: keep.map((c) => c.uid) };
}

const CHARGE_VALUE: Record<string, number> = {
  chargeToDamage: 1,
  chargeToBlock: 0.8,
  chargePersists: 0.8,
  chargePerWisp: 0.2,
  hpForCharge: 0.2,
};

/** Value of 1 Energy that can still be spent on a card in hand this turn. */
const ENERGY_VALUE = 3;

/** Heuristic value of a state from the player's point of view, before ending the turn. */
export function evaluate(s: CombatState, ctx: Ctx): number {
  if (s.phase === 'won') return 1e6 + s.player.hp * 10;
  if (s.phase === 'lost') return -1e6;
  let v = 0;
  const p = s.player;
  const lowHp = 1 + 25 / Math.max(5, p.hp);

  for (const e of s.enemies) {
    if (e.hp <= 0) {
      v += 25;
      continue;
    }
    const def = getEnemy(ctx.content, e.defId);
    v -= e.hp * 1.4;
    v -= e.block * 0.3;
    const w = e.status.wither ?? 0;
    v += Math.min(e.hp, (w * (w + 1)) / 2) * 0.8;
    v += (e.status.exposed ?? 0) * 3;
    if (e.status.weak) v += 2 * e.status.weak;
    if (e.stalled) {
      const i = intentOf(s, ctx, e);
      v += isSteadfast(def) ? 1 : 4 + i.block * 0.3;
    }
  }

  const incoming = incomingDamage(s, ctx);
  const loss = Math.max(0, incoming - p.block);
  // HP carries over between fights, so it is worth more than enemy HP.
  v -= loss * 1.5 * lowHp;
  v += p.hp * 1.5 * lowHp;
  const spare = Math.max(0, p.block - incoming);
  v += spare * ((p.status.ward ?? 0) > 0 ? 0.5 : 0.05);

  const rip = p.status.riposte ?? 0;
  if (rip) {
    let hits = 0;
    for (const e of aliveEnemies(s)) {
      const i = intentOf(s, ctx, e);
      if (!i.skipped) hits += i.hits;
    }
    v += Math.min(rip * hits, 40) * 0.9;
  }
  v += (p.status.strength ?? 0) * 4;
  v += (p.status.wispGrowth ?? 0) * (s.wisps.length + 1) * 2.5;
  for (const w of s.wisps) v += w.power * 2.2 + w.grow * 3 + 1;
  v -= (p.status.weak ?? 0) * 2;
  v -= (p.status.exposed ?? 0) * incoming * 0.3;

  for (const c of ctx.content.colors) v += (s.charge[c.id] ?? 0) * (CHARGE_VALUE[c.quirk] ?? 0.2);
  // Cards in hand and the Energy to play them are worth something while the
  // turn runs; without this the bot never plays Energy or draw cards.
  let affordable = 0;
  for (const inst of s.hand) {
    if (isGated(s, ctx, inst)) continue;
    v += 1.5;
    const cost = costNow(s, getCard(ctx.content, inst.defId));
    if (cost > 0 && cost <= s.energy) affordable++;
  }
  v += ENERGY_VALUE * Math.min(s.energy, affordable);
  return v;
}

function applyWithForesee(s: CombatState, ctx: Ctx, a: CombatAction) {
  step(s, ctx, a);
  while (s.pending && s.phase === 'player') step(s, ctx, foreseeChoice(s, ctx));
}

/** Choose the next action. */
export function chooseAction(s: CombatState, ctx: Ctx): CombatAction {
  if (s.pending) return foreseeChoice(s, ctx);
  const base = evaluate(s, ctx);
  let best: CombatAction = { type: 'endTurn' };
  let bestV = base + 0.5;
  for (const a of legalActions(s, ctx)) {
    if (a.type === 'endTurn') continue;
    const c = cloneCombat(s);
    applyWithForesee(c, ctx, a);
    const v = evaluate(c, ctx);
    if (v > bestV) {
      bestV = v;
      best = a;
    }
  }
  return best;
}

/** Combats longer than this many turns count as a loss (stalemates). */
export const TURN_LIMIT = 50;
