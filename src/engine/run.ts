/**
 * Run layer: a 3-act climb of combats, rewards, shops, rests and events.
 *
 * Phase 1 uses a linear node list per act (fixed template, shuffled middle) so
 * the simulator can play whole runs. The branching map is a phase 3 UI
 * concern and can replace `buildAct` without touching the rest.
 */
import { computeAttunement, nextHighWater, shortfall } from './attunement.js';
import { getCard, type Encounter } from './content.js';
import { createCombat, step as combatStep } from './combat.js';
import { deriveSeed, int, pick, shuffle, weighted } from './rng.js';
import type { Ctx } from './rules.js';
import type { CardDef, ColorMap, CombatAction, CombatState, CombatStats, Rarity } from './types.js';

export type NodeType = 'fight' | 'elite' | 'boss' | 'shop' | 'rest' | 'event' | 'cache';

export interface ShopOffer {
  cardId: string;
  price: number;
  sold: boolean;
}

export type RunPhase = 'combat' | 'reward' | 'shop' | 'rest' | 'event' | 'path' | 'won' | 'lost';

export interface RunStats {
  combatsWon: number;
  elitesWon: number;
  bossesWon: number;
  cardsAdded: number;
  cardsRemoved: number;
  goldSpent: number;
  combat: CombatStats;
}

export interface RunState {
  seed: number;
  rng: number;
  starterId: string;
  colors: string[];
  act: 1 | 2 | 3;
  /** Index into `nodes` of the current node. */
  nodeIndex: number;
  nodes: NodeType[];
  /**
   * In the 'path' phase: positions in `nodes` the player can go to next, one per
   * door. Door 0 is always `nodeIndex` itself. Absent in saves from older builds.
   */
  doors?: number[];
  phase: RunPhase;
  hp: number;
  maxHp: number;
  maxEnergy: number;
  gold: number;
  deck: string[];
  highWater: ColorMap;
  baseline: ColorMap;
  removals: number;
  combat: CombatState | null;
  encounter: Encounter | null;
  rewardCards: string[];
  shop: ShopOffer[];
  combatCount: number;
  stats: RunStats;
}

export type RunAction =
  | { type: 'combat'; action: CombatAction }
  | { type: 'pickCard'; cardId: string | null }
  | { type: 'buy'; index: number }
  | { type: 'remove'; deckIndex: number }
  | { type: 'leaveShop' }
  | { type: 'rest' }
  | { type: 'door'; index: number }
  | { type: 'event'; choice: 'gold' } | { type: 'event'; choice: 'remove'; deckIndex: number };

// Tunables for the run economy. Kept here, not in Rules, until the simulator
// needs to vary them.
export const ECONOMY = {
  fightGold: [12, 18] as [number, number],
  eliteGold: [30, 36] as [number, number],
  bossGold: 80,
  cacheGold: 40,
  eventGold: 35,
  restHealPct: 0.35,
  actHealPct: 0.75,
  removeBase: 75,
  removeStep: 25,
  price: { common: 50, gold: 75, rare: 140 },
  rareChance: { fight: 0.08, elite: 0.35, boss: 1, shop: 0.2 },
  offers: 3,
  shopSize: 5,
  /** Extra max Energy granted after each act's boss (index = act - 1). */
  bossEnergy: [1, 0, 0],
  actScaling: [
    { hp: 1, str: 0 },
    { hp: 1.3, str: 0 },
    { hp: 1.5, str: 1 },
  ],
};

export function startRun(ctx: Ctx, opts: { seed: number; starterId: string }): RunState {
  const starter = ctx.content.starters.find((s) => s.id === opts.starterId);
  if (!starter) throw new Error(`unknown starter ${opts.starterId}`);
  const run: RunState = {
    seed: opts.seed,
    rng: deriveSeed(opts.seed, 1),
    starterId: starter.id,
    colors: [...starter.colors],
    act: 1,
    nodeIndex: 0,
    nodes: [],
    phase: 'combat',
    hp: ctx.rules.playerMaxHp,
    maxHp: ctx.rules.playerMaxHp,
    maxEnergy: ctx.rules.baseEnergy,
    gold: 99,
    deck: [...starter.cards],
    highWater: {},
    baseline: {},
    removals: 0,
    combat: null,
    encounter: null,
    rewardCards: [],
    shop: [],
    combatCount: 0,
    stats: {
      combatsWon: 0,
      elitesWon: 0,
      bossesWon: 0,
      cardsAdded: 0,
      cardsRemoved: 0,
      goldSpent: 0,
      combat: { turns: 0, cardsPlayed: 0, handCardTurns: 0, gatedCardTurns: 0, turnsWithGated: 0, channels: 0, chargeSpent: 0, damageTaken: 0 },
    },
  };
  for (const id of run.deck) for (const c of getCard(ctx.content, id).colors) run.baseline[c] = (run.baseline[c] ?? 0) + 1;
  run.highWater = nextHighWater(run.deck, ctx.content, {});
  run.nodes = buildAct(run);
  enterNode(run, ctx);
  return run;
}

/** 15 nodes: 3 fights, 10 shuffled, a rest, then the boss. */
function buildAct(run: RunState): NodeType[] {
  const middle: NodeType[] = ['fight', 'fight', 'fight', 'fight', 'elite', 'elite', 'shop', 'rest', 'event', 'cache'];
  shuffle(run, middle);
  // Keep elites out of the first middle slot so act 1 starts gently.
  if (middle[0] === 'elite') {
    const k = middle.findIndex((n) => n !== 'elite');
    [middle[0], middle[k]] = [middle[k] as NodeType, 'elite'];
  }
  return ['fight', 'fight', 'fight', ...middle, 'rest', 'boss'];
}

export function attunementNow(run: RunState, ctx: Ctx, deck: readonly string[] = run.deck): ColorMap {
  return computeAttunement(deck, ctx.content, ctx.rules, { highWater: run.highWater, baseline: run.baseline });
}

export function currentNode(run: RunState): NodeType {
  return run.nodes[run.nodeIndex] as NodeType;
}

function enterNode(run: RunState, ctx: Ctx) {
  const node = currentNode(run);
  switch (node) {
    case 'fight':
    case 'elite':
    case 'boss':
      return startCombat(run, ctx, node);
    case 'shop':
      run.shop = buildShop(run, ctx);
      run.phase = 'shop';
      return;
    case 'rest':
      run.phase = 'rest';
      return;
    case 'event':
      run.phase = 'event';
      return;
    case 'cache':
      run.gold += ECONOMY.cacheGold;
      return advance(run, ctx);
  }
}

function startCombat(run: RunState, ctx: Ctx, tier: 'fight' | 'elite' | 'boss') {
  const want = tier === 'fight' ? 'normal' : tier;
  const pool = ctx.content.encounters.filter((e) => e.act === run.act && e.tier === want);
  const enc = pick(run, pool);
  const scale = ECONOMY.actScaling[run.act - 1] ?? { hp: 1, str: 0 };
  run.combatCount++;
  run.encounter = enc;
  run.combat = createCombat(ctx, {
    deck: run.deck,
    hp: run.hp,
    maxHp: run.maxHp,
    maxEnergy: run.maxEnergy,
    attunement: attunementNow(run, ctx),
    enemies: enc.enemies,
    seed: deriveSeed(run.seed, 1000 + run.combatCount),
    enemyHpMult: scale.hp,
    enemyStrength: scale.str,
  });
  run.phase = 'combat';
}

export function stepRun(run: RunState, ctx: Ctx, action: RunAction): void {
  switch (action.type) {
    case 'combat': {
      if (run.phase !== 'combat' || !run.combat) throw new Error('not in combat');
      combatStep(run.combat, ctx, action.action);
      if (run.combat.phase !== 'player') finishCombat(run, ctx);
      return;
    }
    case 'pickCard': {
      if (run.phase !== 'reward') throw new Error('no reward pending');
      if (action.cardId !== null) {
        if (!run.rewardCards.includes(action.cardId)) throw new Error(`card ${action.cardId} not offered`);
        addCard(run, ctx, action.cardId);
      }
      run.rewardCards = [];
      return afterReward(run, ctx);
    }
    case 'buy': {
      if (run.phase !== 'shop') throw new Error('not in a shop');
      const o = run.shop[action.index];
      if (!o || o.sold || o.price > run.gold) throw new Error('cannot buy');
      run.gold -= o.price;
      run.stats.goldSpent += o.price;
      o.sold = true;
      addCard(run, ctx, o.cardId);
      return;
    }
    case 'remove': {
      if (run.phase !== 'shop') throw new Error('not in a shop');
      const price = removePrice(run);
      if (price > run.gold) throw new Error('cannot afford removal');
      run.gold -= price;
      run.stats.goldSpent += price;
      run.removals++;
      removeCard(run, ctx, action.deckIndex);
      return;
    }
    case 'leaveShop':
      if (run.phase !== 'shop') throw new Error('not in a shop');
      return advance(run, ctx);
    case 'door': {
      if (run.phase !== 'path' || !run.doors) throw new Error('no doors to choose');
      const pos = run.doors[action.index];
      if (pos === undefined) throw new Error(`no door ${action.index}`);
      // Choosing a later node swaps it forward, so the act keeps the same set of nodes.
      const i = run.nodeIndex;
      [run.nodes[i], run.nodes[pos]] = [run.nodes[pos] as NodeType, run.nodes[i] as NodeType];
      run.doors = [];
      return enterNode(run, ctx);
    }
    case 'rest':
      if (run.phase !== 'rest') throw new Error('not at a rest site');
      run.hp = Math.min(run.maxHp, run.hp + Math.round(run.maxHp * ECONOMY.restHealPct));
      return advance(run, ctx);
    case 'event':
      if (run.phase !== 'event') throw new Error('no event');
      if (action.choice === 'gold') run.gold += ECONOMY.eventGold;
      else removeCard(run, ctx, action.deckIndex);
      return advance(run, ctx);
  }
}

export function removePrice(run: RunState): number {
  return ECONOMY.removeBase + ECONOMY.removeStep * run.removals;
}

function addCard(run: RunState, ctx: Ctx, id: string) {
  run.deck.push(id);
  run.stats.cardsAdded++;
  run.highWater = nextHighWater(run.deck, ctx.content, run.highWater);
}

function removeCard(run: RunState, ctx: Ctx, idx: number) {
  if (idx < 0 || idx >= run.deck.length) throw new Error(`bad deck index ${idx}`);
  run.deck.splice(idx, 1);
  run.stats.cardsRemoved++;
  run.highWater = nextHighWater(run.deck, ctx.content, run.highWater);
}

function finishCombat(run: RunState, ctx: Ctx) {
  const c = run.combat as CombatState;
  const agg = run.stats.combat;
  for (const k of Object.keys(agg) as (keyof CombatStats)[]) agg[k] += c.stats[k];
  run.hp = Math.max(0, c.player.hp);
  const node = currentNode(run);
  run.combat = null;
  if (c.phase === 'lost') {
    run.phase = 'lost';
    return;
  }
  run.stats.combatsWon++;
  if (node === 'elite') run.stats.elitesWon++;
  if (node === 'boss') run.stats.bossesWon++;
  const g = node === 'boss' ? ECONOMY.bossGold : node === 'elite' ? int(run, ...ECONOMY.eliteGold) : int(run, ...ECONOMY.fightGold);
  run.gold += g;
  run.rewardCards = rollOffers(run, ctx, node === 'boss' ? 'boss' : node === 'elite' ? 'elite' : 'fight', ECONOMY.offers, ctx.rules.rewardSlack, { in: runHours(run, ctx) });
  run.phase = 'reward';
}

function afterReward(run: RunState, ctx: Ctx) {
  if (currentNode(run) === 'boss') {
    run.maxEnergy += ECONOMY.bossEnergy[run.act - 1] ?? 0;
    if (run.act === 3) {
      run.phase = 'won';
      return;
    }
    run.act = (run.act + 1) as 2 | 3;
    run.hp = Math.min(run.maxHp, run.hp + Math.round((run.maxHp - run.hp) * ECONOMY.actHealPct));
    run.nodes = buildAct(run);
    run.nodeIndex = 0;
    return enterNode(run, ctx);
  }
  advance(run, ctx);
}

function advance(run: RunState, ctx: Ctx) {
  run.nodeIndex++;
  if (run.nodeIndex >= run.nodes.length) throw new Error('ran off the end of the act');
  const doors = doorsAt(run);
  if (doors.length > 1) {
    run.doors = doors;
    run.phase = 'path';
    return;
  }
  enterNode(run, ctx);
}

/** First and last index of the shuffled middle of an act, where the player picks doors. */
export const DOOR_SPAN = { first: 3, fromEnd: 2, max: 3 } as const;

/**
 * Doors before the current node: the planned node plus up to two later middle
 * nodes of other types, nearest first. One type left means no choice.
 */
export function doorsAt(run: RunState): number[] {
  const i = run.nodeIndex;
  const last = run.nodes.length - 1 - DOOR_SPAN.fromEnd;
  if (i < DOOR_SPAN.first || i > last) return [];
  const out: number[] = [i];
  const seen = new Set<NodeType>([run.nodes[i] as NodeType]);
  for (let j = i + 1; j <= last && out.length < DOOR_SPAN.max; j++) {
    const t = run.nodes[j] as NodeType;
    if (seen.has(t)) continue;
    seen.add(t);
    out.push(j);
  }
  return out;
}

/** Cards that can appear as rewards or in shops. */
/** Colorless Chorus cards are only offered once the deck has 3 or more Hours. */
function needsChorus3(c: CardDef): boolean {
  return c.colors.length === 0 && c.effects.some((e) => e.type === 'if' && 'chorus' in e.cond && e.cond.chorus >= 3);
}

export function rewardPool(ctx: Ctx): CardDef[] {
  return Object.values(ctx.content.cards).filter((c) => c.rarity !== 'basic');
}

/**
 * The Hours a run draws rewards from: its two starting Hours, plus any Hour it
 * has committed to with at least `rules.extraHourPips` Attunement (from shop
 * buys). Rewards never offer cards outside these.
 */
export function runHours(run: RunState, ctx: Ctx): string[] {
  const att = attunementNow(run, ctx);
  const out = [...run.colors];
  for (const [c, v] of Object.entries(att)) if (!out.includes(c) && (v ?? 0) >= ctx.rules.extraHourPips) out.push(c);
  return out;
}

/**
 * Roll card offers.
 * - `slack`: only cards whose Attunement shortfall, after adding the card to
 *   the deck, is at most this (Infinity disables).
 * - `hours`: only cards whose colors are all in this list (colorless always
 *   passes); `offHours` instead requires at least one color outside it.
 */
export function rollOffers(
  run: RunState,
  ctx: Ctx,
  kind: 'fight' | 'elite' | 'boss' | 'shop',
  n: number,
  slack: number,
  hours?: { in: string[] } | { out: string[] },
): string[] {
  const all = rewardPool(ctx);
  const deckColors = new Set(run.deck.flatMap((id) => getCard(ctx.content, id).colors));
  const inHours = (c: CardDef) => {
    if (!hours) return true;
    if ('in' in hours) return c.colors.every((x) => hours.in.includes(x));
    return c.colors.some((x) => !hours.out.includes(x));
  };
  const ok = (c: CardDef) =>
    inHours(c) && (!needsChorus3(c) || deckColors.size >= 3) && shortfall(c, attunementNow(run, ctx, [...run.deck, c.id])) <= slack;
  const byRarity = (r: Rarity) => all.filter((c) => c.rarity === r && ok(c));
  const commons = byRarity('common');
  const rares = byRarity('rare');
  const out: string[] = [];
  for (let i = 0; i < n * 4 && out.length < n; i++) {
    const wantRare = weighted(run, [true, false], [ECONOMY.rareChance[kind], 1 - ECONOMY.rareChance[kind]]);
    const pool = (wantRare && rares.length ? rares : commons.length ? commons : rares).filter((c) => !out.includes(c.id));
    if (!pool.length) break;
    out.push(pick(run, pool).id);
  }
  return out;
}

function buildShop(run: RunState, ctx: Ctx): ShopOffer[] {
  // Most of the shop is your Hours, up to one Attunement short (a deliberate
  // bet). One slot is a playable card from another Hour: the way into a third.
  const hours = runHours(run, ctx);
  const mine = rollOffers(run, ctx, 'shop', ECONOMY.shopSize - 1, ctx.rules.shopSlack, { in: hours });
  const wild = rollOffers(run, ctx, 'shop', 1, 0, { out: hours });
  const ids = [...mine, ...wild];
  return ids.map((id) => {
    const c = getCard(ctx.content, id);
    const base = c.rarity === 'rare' ? ECONOMY.price.rare : c.colors.length > 1 ? ECONOMY.price.gold : ECONOMY.price.common;
    return { cardId: id, price: Math.round(base * (0.9 + 0.2 * (int(run, 0, 100) / 100))), sold: false };
  });
}
