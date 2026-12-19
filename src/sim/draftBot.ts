/**
 * Out-of-combat decisions: card picks, shop, removal, events.
 *
 * Strategies differ only in how picky they are and how much they remove, so
 * the simulator can compare thin and thick decks under each Attunement formula.
 * The bots do not know which formula is active.
 */
import { shortfall } from '../engine/attunement.js';
import { getCard } from '../engine/content.js';
import type { Ctx } from '../engine/rules.js';
import { attunementNow, kindledIdOf, kindleTargets, mapChoices, removePrice, type RunAction, type RunState } from '../engine/run.js';
import { keepsakeDef } from '../engine/keepsakes.js';
import { CARD_VALUES } from './cardValues.js';

export interface Strategy {
  name: string;
  /** Take a reward card only if its pick score reaches this. */
  takeThreshold: number;
  /** Take the free removal at events. */
  eventRemoves: boolean;
  /** Pay for removal at shops (before buying cards). */
  shopRemoves: boolean;
  /** Buy at shops if the best offer scores at least this. */
  buyThreshold: number;
}

export const STRATEGIES: Record<string, Strategy> = {
  /** Takes every reward, never removes. */
  thick: { name: 'thick', takeThreshold: -Infinity, eventRemoves: false, shopRemoves: false, buyThreshold: 4 },
  /** Skips weak rewards, takes free removals only. */
  balanced: { name: 'balanced', takeThreshold: 4.5, eventRemoves: true, shopRemoves: false, buyThreshold: 5.5 },
  /** Skips more, pays to remove basics at every shop. */
  thin: { name: 'thin', takeThreshold: 5.5, eventRemoves: true, shopRemoves: true, buyThreshold: 6 },
};

/** How much the bot wants a card right now. */
export function pickScore(run: RunState, ctx: Ctx, cardId: string): number {
  const c = getCard(ctx.content, cardId);
  // Measured strength from the card audit (0 = as good as a basic attack),
  // mapped onto the old rating scale; hand-set rating only as a fallback.
  const measured = CARD_VALUES[c.base ?? cardId];
  let v = measured === undefined ? c.rating : 4 + measured / 8;
  // Kindled: worth about a third more than the base card's edge over a basic.
  if (c.kindled) v += 0.6;
  const off = c.colors.filter((x) => !run.colors.includes(x)).length;
  v -= off * 3;
  const short = shortfall(c, attunementNow(run, ctx, [...run.deck, cardId]));
  v -= short * 1.5;
  return v;
}

/** Index of the card the bot would remove first (lowest rating, basics first). */
export function removalTarget(run: RunState, ctx: Ctx): number {
  let best = -1;
  let bestV = Infinity;
  run.deck.forEach((id, i) => {
    const c = getCard(ctx.content, id);
    // Keep signature cards; prefer cutting basic Blocks after attacks are thin.
    if (id.startsWith('sig_')) return;
    const v = c.rating + (c.type === 'skill' ? 0.1 : 0);
    if (v < bestV) {
      bestV = v;
      best = i;
    }
  });
  return best;
}

/** The next run-level action (outside combat). */
export function chooseRunAction(run: RunState, ctx: Ctx, strat: Strategy): RunAction {
  switch (run.phase) {
    case 'reward': {
      let best: string | null = null;
      let bestV = -Infinity;
      for (const id of run.rewardCards) {
        const v = pickScore(run, ctx, id);
        if (v > bestV) {
          bestV = v;
          best = id;
        }
      }
      return { type: 'pickCard', cardId: best !== null && bestV >= strat.takeThreshold ? best : null };
    }
    case 'shop': {
      const minDeck = 8;
      if (strat.shopRemoves && run.gold >= removePrice(run) && run.deck.length > minDeck) {
        const idx = removalTarget(run, ctx);
        if (idx >= 0 && getCard(ctx.content, run.deck[idx] as string).rating <= 3) return { type: 'remove', deckIndex: idx };
      }
      const k = run.shopKeep;
      if (k && !k.sold && k.price <= run.gold && keepsakeDef(k.id).botValue >= 5) return { type: 'buyKeepsake' };
      let bi = -1;
      let bv = -Infinity;
      run.shop.forEach((o, i) => {
        if (o.sold || o.price > run.gold) return;
        const v = pickScore(run, ctx, o.cardId);
        if (v > bv) {
          bv = v;
          bi = i;
        }
      });
      if (bi >= 0 && bv >= strat.buyThreshold) return { type: 'buy', index: bi };
      return { type: 'leaveShop' };
    }
    case 'rest': {
      const ts = ctx.rules.progression?.kindle ? kindleTargets(run, ctx) : [];
      if (ts.length && run.hp / run.maxHp >= 0.55) return { type: 'kindle', deckIndex: bestKindle(run, ctx, ts) };
      return { type: 'rest' };
    }
    case 'keepsake': {
      const offer = run.keepsakeOffer ?? [];
      let best: string | null = null;
      let bv = -Infinity;
      for (const id of offer) {
        const v = keepsakeDef(id).botValue;
        if (v > bv) {
          bv = v;
          best = id;
        }
      }
      return { type: 'pickKeepsake', id: best };
    }
    case 'path':
      return { type: 'move', node: chooseRoom(run) };
    case 'event': {
      if (strat.eventRemoves && run.deck.length > 8) {
        const idx = removalTarget(run, ctx);
        if (idx >= 0) return { type: 'event', choice: 'remove', deckIndex: idx };
      }
      return { type: 'event', choice: 'gold' };
    }
    default:
      throw new Error(`no run decision in phase ${run.phase}`);
  }
}

/**
 * Route policy: a simple, deterministic read of the run state. Heal when hurt,
 * shop when rich, take Dreads only when healthy, otherwise prefer fights for cards.
 * Looks one floor ahead so a branch leading to a Hearth counts when hurt.
 */
export function chooseRoom(run: RunState): number {
  const hpPct = run.hp / run.maxHp;
  const score = (t: string): number => {
    switch (t) {
      case 'rest':
        return hpPct < 0.55 ? 4 : hpPct < 0.8 ? 1.2 : 0.3;
      case 'shop':
        return run.gold >= 150 ? 2.6 : run.gold >= 90 ? 1.1 : 0.2;
      case 'elite':
        return hpPct > 0.75 ? 2.2 : hpPct > 0.55 ? 0.6 : -2;
      case 'event':
        return 1.2;
      case 'cache':
        return 1.5;
      case 'boss':
        return 0;
      default:
        return hpPct < 0.35 ? 0.4 : 1.6;
    }
  };
  let best = -1;
  let bestV = -Infinity;
  for (const id of mapChoices(run)) {
    const n = run.map.nodes[id]!;
    const ahead = n.next.map((x) => score(run.map.nodes[x]!.type));
    const v = score(n.type) + 0.4 * (ahead.length ? Math.max(...ahead) : 0);
    if (v > bestV) {
      bestV = v;
      best = id;
    }
  }
  return best;
}

/** Deck index whose Kindle gains the most (non-basics first, then by value). */
export function bestKindle(run: RunState, ctx: Ctx, targets: number[]): number {
  let best = targets[0] as number;
  let bv = -Infinity;
  for (const i of targets) {
    const id = run.deck[i] as string;
    const k = kindledIdOf(ctx, id);
    if (!k) continue;
    const c = getCard(ctx.content, id);
    const v = pickScore(run, ctx, id) + (c.rarity === 'basic' ? -2 : 0);
    if (v > bv) {
      bv = v;
      best = i;
    }
  }
  return best;
}
