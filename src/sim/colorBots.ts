/**
 * Drafting bots for the color lab. Each bot has a color plan and plays to the
 * strengths of the rule set it runs under:
 *
 * - pair: drafts the run's Hours (the starting pair, plus any Hour it paid for).
 * - mono: drafts one Hour only, never another (alternates between the pair's
 *         two Hours by seed; colorless cards allowed).
 * - tri:  drafts the pair plus one more Hour, taken from the shop's off-Hour
 *         slot or bought with the Attune service, and values Chorus cards.
 * - open: for 'lead' starts. Stays open across Hours, leans toward the Hour it
 *         already holds most of, then drafts the pair once a partner joins.
 *
 * All bots read signposts: a gold card of their Hours gets a small bonus, as a
 * drafter would move in on a pair's payoff.
 */
import { shortfall } from '../engine/attunement.js';
import { getCard } from '../engine/content.js';
import type { Ctx } from '../engine/rules.js';
import { attunePrice, attunementNow, type RunAction, type RunState } from '../engine/run.js';
import type { CardDef } from '../engine/types.js';
import { CARD_VALUES } from './cardValues.js';
import { chooseRoom, removalTarget } from './draftBot.js';

export type ColorPlan = 'pair' | 'mono' | 'tri' | 'open';

export interface ColorBot {
  plan: ColorPlan;
  takeThreshold: number;
  buyThreshold: number;
  eventRemoves: boolean;
}

export const BOTS: Record<ColorPlan, ColorBot> = {
  pair: { plan: 'pair', takeThreshold: 4.5, buyThreshold: 5.5, eventRemoves: true },
  mono: { plan: 'mono', takeThreshold: 4.5, buyThreshold: 5.5, eventRemoves: true },
  tri: { plan: 'tri', takeThreshold: 4.5, buyThreshold: 5.0, eventRemoves: true },
  open: { plan: 'open', takeThreshold: 4.5, buyThreshold: 5.5, eventRemoves: true },
};

const starterPair = (run: RunState) => run.starterId.split('_').filter((x) => x !== 'mono');

/** The Hour a mono bot drafts. */
export function monoHour(run: RunState): string {
  const p = starterPair(run);
  return p[run.seed % p.length] as string;
}

/** The extra Hour a tri bot wants under the paid Attune service. */
export function triTarget(run: RunState, ctx: Ctx): string {
  const p = starterPair(run).length === 1 ? run.colors : starterPair(run);
  const others = ctx.content.colors.map((c) => c.id).filter((c) => !p.includes(c));
  return others[run.seed % others.length] as string;
}

function addedPips(run: RunState, ctx: Ctx): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of run.deck) {
    const c = getCard(ctx.content, id);
    if (c.rarity === 'basic') continue;
    for (const h of c.colors) out[h] = (out[h] ?? 0) + 1 / c.colors.length;
  }
  return out;
}

/** Off-Hour penalty per color of `c` for this bot right now. */
function offPenalty(run: RunState, ctx: Ctx, bot: ColorBot, c: CardDef): number {
  if (!c.colors.length) return 0;
  const pair = starterPair(run);
  switch (bot.plan) {
    case 'pair':
      return 3 * c.colors.filter((x) => !run.colors.includes(x)).length;
    case 'mono': {
      // Strict: a mono deck never takes another Hour's card.
      const h = monoHour(run);
      return c.colors.some((x) => x !== h) ? 99 : 0;
    }
    case 'tri': {
      if (pair.length === 1) return offPenalty(run, ctx, { ...bot, plan: 'open' }, c);
      const pips = addedPips(run, ctx);
      const third = run.colors.find((x) => !pair.includes(x)) ?? Object.keys(pips).filter((x) => !pair.includes(x)).sort((a, b) => (pips[b] ?? 0) - (pips[a] ?? 0))[0];
      let p = 0;
      for (const x of c.colors) {
        if (pair.includes(x) || x === third) continue;
        p += third ? 3 : 0.5;
      }
      return p;
    }
    case 'open': {
      if (run.colors.length >= 2) return 3 * c.colors.filter((x) => !run.colors.includes(x)).length;
      const pips = addedPips(run, ctx);
      let p = 0;
      for (const x of c.colors) if (x !== run.colors[0]) p += Math.max(0, 1 - 0.75 * (pips[x] ?? 0));
      return p;
    }
  }
}

export function labScore(run: RunState, ctx: Ctx, bot: ColorBot, cardId: string): number {
  const c = getCard(ctx.content, cardId);
  const measured = CARD_VALUES[c.base ?? cardId];
  let v = measured === undefined ? c.rating : 4 + measured / 8;
  v -= offPenalty(run, ctx, bot, c);
  v -= 1.5 * shortfall(c, attunementNow(run, ctx, [...run.deck, cardId]));
  const mine = bot.plan === 'mono' ? [monoHour(run)] : run.colors;
  if (c.colors.length > 1 && c.colors.every((x) => mine.includes(x))) v += 1;
  if (bot.plan === 'tri' && c.colors.length === 0) v += 1.5;
  return v;
}

export function labRunAction(run: RunState, ctx: Ctx, bot: ColorBot): RunAction {
  switch (run.phase) {
    case 'reward': {
      let best: string | null = null;
      let bestV = -Infinity;
      for (const id of run.rewardCards) {
        const v = labScore(run, ctx, bot, id);
        if (v > bestV) [best, bestV] = [id, v];
      }
      return { type: 'pickCard', cardId: best !== null && bestV >= bot.takeThreshold ? best : null };
    }
    case 'shop': {
      if (bot.plan === 'tri' && ctx.rules.thirdHour === 'paid' && run.colors.length === 2 && run.gold >= attunePrice(run, ctx)) {
        return { type: 'attune', color: triTarget(run, ctx) };
      }
      let bi = -1;
      let bv = -Infinity;
      run.shop.forEach((o, i) => {
        if (o.sold || o.price > run.gold) return;
        const v = labScore(run, ctx, bot, o.cardId);
        if (v > bv) [bi, bv] = [i, v];
      });
      if (bi >= 0 && bv >= bot.buyThreshold) return { type: 'buy', index: bi };
      return { type: 'leaveShop' };
    }
    case 'path':
      // Same routing as the draft bot, so every rule set walks the same kind of map.
      return { type: 'move', node: chooseRoom(run) };
    case 'rest':
      return { type: 'rest' };
    case 'keepsake':
      return { type: 'pickKeepsake', id: run.keepsakeOffer?.[0] ?? null };
    case 'event': {
      if (bot.eventRemoves && run.deck.length > 8) {
        const idx = removalTarget(run, ctx);
        if (idx >= 0) return { type: 'event', choice: 'remove', deckIndex: idx };
      }
      return { type: 'event', choice: 'gold' };
    }
    default:
      throw new Error(`no run decision in phase ${run.phase}`);
  }
}
