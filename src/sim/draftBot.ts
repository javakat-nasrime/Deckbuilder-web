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
import { attunementNow, removePrice, type RunAction, type RunState } from '../engine/run.js';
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
  const measured = CARD_VALUES[cardId];
  let v = measured === undefined ? c.rating : 4 + measured / 8;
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
    case 'rest':
      return { type: 'rest' };
    case 'path':
      // Door 0 keeps the act's planned order, so sim results match the linear layout.
      return { type: 'door', index: 0 };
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
