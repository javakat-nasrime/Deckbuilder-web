/**
 * Run layer: a 3-act climb of combats, rewards, shops, rests and events.
 *
 * Each act is a branching map (see map.ts) climbed one room at a time to the
 * boss; `nodes` records the room types visited so far.
 */
import { computeAttunement, nextHighWater, shortfall } from './attunement.js';
import { getCard, type Encounter } from './content.js';
import { createCombat, step as combatStep } from './combat.js';
import { generateMap, MAP_FLOORS, type ActMap } from './map.js';
import { deriveSeed, int, pick, shuffle, weighted } from './rng.js';
import type { Ctx } from './rules.js';
import { KEEPSAKES, keepsakeDef, sumMods, type KeepRarity } from './keepsakes.js';
import type { CardDef, ColorMap, CombatAction, CombatState, CombatStats, KeepMods, Rarity } from './types.js';

export type NodeType = 'fight' | 'elite' | 'boss' | 'shop' | 'rest' | 'event' | 'cache';

export interface ShopOffer {
  cardId: string;
  price: number;
  sold: boolean;
}

export type RunPhase = 'combat' | 'reward' | 'keepsake' | 'shop' | 'rest' | 'event' | 'path' | 'won' | 'lost';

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
  /** Floor of the current room in this act (0-based); -1 before the first room. */
  nodeIndex: number;
  /** Room types visited this act, one per floor so far. */
  nodes: NodeType[];
  /** This act's branching map. */
  map: ActMap;
  /** Map id of the current room; -1 before the first room. */
  mapPos: number;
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
  /** Rare offset for rules.rarePity (absent in older saves = start value). */
  rareOffset?: number;
  /** Times the shop's Attune service was used (rules.thirdHour 'paid'). */
  attunes?: number;
  /** rules.progression: keepsakes held, in pickup order. */
  keepsakes?: string[];
  /** Keepsakes to pick from (phase 'keepsake'). */
  keepsakeOffer?: string[];
  /** The Peddler's keepsake for sale. */
  shopKeep?: { id: string; price: number; sold: boolean } | null;
  /** Keepsake found in the last cache, for the UI. */
  found?: string;
  /** Cards Kindled this run. */
  kindles?: number;
}

export type RunAction =
  | { type: 'combat'; action: CombatAction }
  | { type: 'pickCard'; cardId: string | null }
  | { type: 'buy'; index: number }
  | { type: 'remove'; deckIndex: number }
  | { type: 'leaveShop' }
  | { type: 'attune'; color: string }
  | { type: 'rest' }
  | { type: 'kindle'; deckIndex: number }
  | { type: 'pickKeepsake'; id: string | null }
  | { type: 'buyKeepsake' }
  | { type: 'move'; node: number }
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
  price: { common: 50, uncommon: 65, gold: 75, rare: 140 },
  rareChance: { fight: 0.08, elite: 0.35, boss: 1, shop: 0.2 },
  offers: 3,
  shopSize: 5,
  /** Extra max Energy granted after each act's boss (index = act - 1). */
  bossEnergy: [1, 0, 0],
  actScaling: [
    { hp: 1.2, str: 0 },
    { hp: 1.5, str: 1 },
    { hp: 1.7, str: 2 },
  ],
};

/** opts.major: the major Hour (rules.wheelSplit 'major'); goes first in run.colors. Default: the starter's first Hour. */
export function startRun(ctx: Ctx, opts: { seed: number; starterId: string; major?: string }): RunState {
  const starter = ctx.content.starters.find((s) => s.id === opts.starterId);
  if (!starter) throw new Error(`unknown starter ${opts.starterId}`);
  const run: RunState = {
    seed: opts.seed,
    rng: deriveSeed(opts.seed, 1),
    starterId: starter.id,
    colors: opts.major && starter.colors.includes(opts.major) ? [opts.major, ...starter.colors.filter((c) => c !== opts.major)] : [...starter.colors],
    act: 1,
    nodeIndex: -1,
    nodes: [],
    map: { nodes: [], boss: -1 },
    mapPos: -1,
    phase: 'path',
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
  if (ctx.rules.progression?.keepsakes) run.keepsakes = [];
  for (const id of run.deck) for (const c of getCard(ctx.content, id).colors) run.baseline[c] = (run.baseline[c] ?? 0) + 1;
  run.highWater = nextHighWater(run.deck, ctx.content, {});
  startAct(run);
  return run;
}

/** Rooms in an act, counting the boss. */
export const ACT_LENGTH = MAP_FLOORS + 1;

function startAct(run: RunState) {
  // Each act's map has its own seed, so it never depends on choices made earlier in the run.
  run.map = generateMap({ rng: deriveSeed(run.seed, 100 + run.act) });
  run.nodes = [];
  run.nodeIndex = -1;
  run.mapPos = -1;
  run.phase = 'path';
}

/** Map ids the player can move to next. */
export function mapChoices(run: RunState): number[] {
  if (run.mapPos < 0) return run.map.nodes.filter((n) => n.floor === 0).map((n) => n.id);
  return run.map.nodes[run.mapPos]?.next ?? [];
}

export function attunementNow(run: RunState, ctx: Ctx, deck: readonly string[] = run.deck): ColorMap {
  const att = computeAttunement(deck, ctx.content, ctx.rules, { highWater: run.highWater, baseline: run.baseline });
  const base = ctx.rules.baseAttunement;
  if (base) for (const c of run.colors) att[c] = (att[c] ?? 0) + base;
  return att;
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
      if (ctx.rules.progression?.shopKeepsake) {
        const id = rollKeepsakes(run, ctx, 1, [0.5, 0.35, 0.15])[0];
        const pr = ctx.rules.progression.keepPrice;
        run.shopKeep = id ? { id, price: pr[keepsakeDef(id).rarity as 'common'] ?? pr.rare, sold: false } : null;
      }
      run.phase = 'shop';
      return;
    case 'rest':
      run.phase = 'rest';
      return;
    case 'event':
      run.phase = 'event';
      return;
    case 'cache': {
      const found = ctx.rules.progression?.cacheKeepsake ? rollKeepsakes(run, ctx, 1, [0.65, 0.35, 0])[0] : undefined;
      if (found) {
        takeKeepsake(run, ctx, found);
        run.found = found;
      } else run.gold += ECONOMY.cacheGold;
      return advance(run, ctx);
    }
  }
}

function startCombat(run: RunState, ctx: Ctx, tier: 'fight' | 'elite' | 'boss') {
  const want = tier === 'fight' ? 'normal' : tier;
  const pool = ctx.content.encounters.filter((e) => e.act === run.act && e.tier === want);
  const enc = pick(run, pool);
  const scale = ECONOMY.actScaling[run.act - 1] ?? { hp: 1, str: 0 };
  run.combatCount++;
  run.encounter = enc;
  const prog = ctx.rules.progression;
  run.combat = createCombat(ctx, {
    keepsakes: run.keepsakes,
    gift: prog?.startGift ? run.colors[0] : undefined,
    hours: [...run.colors],
    deck: run.deck,
    hp: run.hp,
    maxHp: run.maxHp,
    maxEnergy: run.maxEnergy + (runMods(run).energy ?? 0),
    attunement: attunementNow(run, ctx),
    enemies: enc.enemies,
    seed: deriveSeed(run.seed, 1000 + run.combatCount),
    enemyHpMult: scale.hp * (prog?.enemyHp[tier] ?? 1),
    bossHpMult: prog?.enemyHp.boss ?? 1,
    enemyStrength: scale.str,
    wheelHours: [...run.colors],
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
      if (run.keepsakeOffer?.length) {
        run.phase = 'keepsake';
        return;
      }
      return afterReward(run, ctx);
    }
    case 'pickKeepsake': {
      if (run.phase !== 'keepsake') throw new Error('no keepsake pending');
      if (action.id !== null) {
        if (!run.keepsakeOffer?.includes(action.id)) throw new Error(`keepsake ${action.id} not offered`);
        takeKeepsake(run, ctx, action.id);
      }
      run.keepsakeOffer = [];
      return afterReward(run, ctx);
    }
    case 'buyKeepsake': {
      if (run.phase !== 'shop') throw new Error('not in a shop');
      const k = run.shopKeep;
      if (!k || k.sold || k.price > run.gold) throw new Error('cannot buy keepsake');
      run.gold -= k.price;
      run.stats.goldSpent += k.price;
      k.sold = true;
      takeKeepsake(run, ctx, k.id);
      return;
    }
    case 'kindle': {
      if (run.phase !== 'rest' || !ctx.rules.progression?.kindle) throw new Error('cannot Kindle here');
      kindleAt(run, ctx, action.deckIndex);
      const heal = runMods(run).kindleHeal ?? 0;
      if (heal) run.hp = Math.min(run.maxHp, run.hp + heal);
      return advance(run, ctx);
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
    case 'attune': {
      if (run.phase !== 'shop') throw new Error('not in a shop');
      if (ctx.rules.thirdHour !== 'paid') throw new Error('Attune is not offered under these rules');
      if (run.colors.includes(action.color) || !ctx.content.colors.some((c) => c.id === action.color)) throw new Error(`cannot attune to ${action.color}`);
      const price = attunePrice(run, ctx);
      if (price > run.gold) throw new Error('cannot afford Attune');
      run.gold -= price;
      run.stats.goldSpent += price;
      run.attunes = (run.attunes ?? 0) + 1;
      run.colors.push(action.color);
      return;
    }
    case 'move': {
      if (run.phase !== 'path') throw new Error('not choosing a room');
      if (!mapChoices(run).includes(action.node)) throw new Error(`room ${action.node} not reachable`);
      const room = run.map.nodes[action.node]!;
      run.mapPos = room.id;
      run.nodeIndex = room.floor;
      run.nodes.push(room.type);
      return enterNode(run, ctx);
    }
    case 'rest':
      if (run.phase !== 'rest') throw new Error('not at a rest site');
      run.hp = Math.min(run.maxHp, run.hp + Math.round(run.maxHp * ECONOMY.restHealPct) + (runMods(run).hearthHeal ?? 0));
      return advance(run, ctx);
    case 'event':
      if (run.phase !== 'event') throw new Error('no event');
      if (action.choice === 'gold') run.gold += ECONOMY.eventGold;
      else removeCard(run, ctx, action.deckIndex);
      return advance(run, ctx);
  }
}

export function attunePrice(run: RunState, ctx: Ctx): number {
  return ctx.rules.attunePrice + ctx.rules.attuneStep * (run.attunes ?? 0);
}

export function removePrice(run: RunState): number {
  return ECONOMY.removeBase + ECONOMY.removeStep * run.removals;
}

function addCard(run: RunState, ctx: Ctx, id: string) {
  run.deck.push(id);
  run.stats.cardsAdded++;
  run.highWater = nextHighWater(run.deck, ctx.content, run.highWater);
  // 'lead' start: the first other Hour to reach extraHourPips becomes the partner.
  if (ctx.rules.startMode === 'lead' && run.colors.length === 1) {
    const att = attunementNow(run, ctx);
    let best: string | null = null;
    for (const c of ctx.content.colors) {
      if (c.id === run.colors[0]) continue;
      const v = att[c.id] ?? 0;
      if (v >= ctx.rules.extraHourPips && (best === null || v > (att[best] ?? 0))) best = c.id;
    }
    if (best) run.colors.push(best);
  }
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
  for (const k of Object.keys(agg) as (keyof CombatStats)[]) agg[k] = (agg[k] ?? 0) + (c.stats[k] ?? 0);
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
  const mods = runMods(run);
  run.gold += g + (mods.fightGold ?? 0);
  if (mods.afterFightLoseHp) run.hp = Math.max(1, run.hp - mods.afterFightLoseHp);
  const kind = node === 'boss' ? 'boss' : node === 'elite' ? 'elite' : 'fight';
  run.rewardCards =
    ctx.rules.offerMode === 'slots' ? rollSlots(run, ctx, kind) : rollOffers(run, ctx, kind, ECONOMY.offers + (mods.rewardCards ?? 0), ctx.rules.rewardSlack, { in: runHours(run, ctx) }, true);
  const prog = ctx.rules.progression;
  if (prog?.kindle) {
    const ch = prog.actKindleChance[run.act - 1] ?? 0;
    run.rewardCards = run.rewardCards.map((id) => (ch > 0 && weighted(run, [true, false], [ch, 1 - ch]) ? (kindledIdOf(ctx, id) ?? id) : id));
    if (kind === 'elite' && prog.eliteKindledCard && run.rewardCards.length && !run.rewardCards.some((id) => id.endsWith('+'))) {
      const i = int(run, 0, run.rewardCards.length - 1);
      run.rewardCards[i] = kindledIdOf(ctx, run.rewardCards[i] as string) ?? (run.rewardCards[i] as string);
    }
  }
  run.keepsakeOffer = [];
  if (prog?.keepsakes) {
    if (kind === 'elite') {
      // One keepsake tied to your Hours, the rest neutral (any, if a side runs out).
      const hour = rollKeepsakes(run, ctx, 1, prog.eliteKeepWeights, 'hour');
      const rest = rollKeepsakes(run, ctx, prog.eliteKeepsakeChoices - hour.length, prog.eliteKeepWeights, 'neutral', hour);
      run.keepsakeOffer = [...hour, ...rest];
      if (run.keepsakeOffer.length < prog.eliteKeepsakeChoices)
        run.keepsakeOffer.push(...rollKeepsakes(run, ctx, prog.eliteKeepsakeChoices - run.keepsakeOffer.length, prog.eliteKeepWeights, undefined, run.keepsakeOffer));
    }
    if (kind === 'boss' && run.act < 3) run.keepsakeOffer = rollKeepsakes(run, ctx, prog.bossKeepsakeChoices, 'boss');
  }
  run.phase = 'reward';
}

/**
 * Simulator only: end the current combat as a win with no HP lost, so
 * draft-only replays can walk thousands of runs' reward screens quickly.
 */
export function winCombatForSim(run: RunState, ctx: Ctx): void {
  if (run.phase !== 'combat' || !run.combat) throw new Error('not in combat');
  run.combat.phase = 'won';
  run.combat.player.hp = run.hp;
  finishCombat(run, ctx);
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
    return startAct(run);
  }
  advance(run, ctx);
}

function advance(run: RunState, _ctx: Ctx) {
  if (currentNode(run) === 'boss') throw new Error('ran off the end of the act');
  run.phase = 'path';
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
  const out = [...run.colors];
  if (ctx.rules.thirdHour !== 'shopWild') return out;
  const att = attunementNow(run, ctx);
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
  /** Card rewards move the rare offset (rules.rarePity); shops only read it. */
  track = false,
): string[] {
  const all = rewardPool(ctx);
  const inHours = (c: CardDef) => {
    if (!hours) return true;
    if ('in' in hours) return c.colors.every((x) => hours.in.includes(x));
    return c.colors.some((x) => !hours.out.includes(x));
  };
  const ok = offerFilter(run, ctx, slack);
  const byRarity = (r: Rarity) => all.filter((c) => tierOf(c, ctx) === r && inHours(c) && ok(c));
  const commons = byRarity('common');
  const uncommons = byRarity('uncommon');
  const rares = byRarity('rare');
  const out: string[] = [];
  for (let i = 0; i < n * 4 && out.length < n; i++) {
    const tier = rollTier(run, ctx, kind, track);
    // Filter out cards already on this screen before choosing the rarity pool,
    // so an exhausted rare pool falls back to commons instead of ending the screen.
    const r = rares.filter((c) => !out.includes(c.id));
    const u = uncommons.filter((c) => !out.includes(c.id));
    const cm = commons.filter((c) => !out.includes(c.id));
    const pool = tier === 'rare' && r.length ? r : tier === 'uncommon' && u.length ? u : cm.length ? cm : u.length ? u : r;
    if (!pool.length) break;
    out.push(pick(run, pool).id);
  }
  return out;
}

/** Cards that may be offered now: Chorus 3 rule and Attunement slack. */
function offerFilter(run: RunState, ctx: Ctx, slack: number): (c: CardDef) => boolean {
  const deckColors = new Set(run.deck.flatMap((id) => getCard(ctx.content, id).colors));
  const now = attunementNow(run, ctx);
  return (c) => (!needsChorus3(c) || Math.max(deckColors.size, run.colors.length) >= 3) && shortfall(c, ctx.rules.offerCountsOwnPips ? attunementNow(run, ctx, [...run.deck, c.id]) : now) <= slack;
}

/** Rarity a card rolls as: uncommons count as commons unless rules.progression.rarity3. */
export function tierOf(c: CardDef, ctx: Ctx): Rarity {
  return c.rarity === 'uncommon' && !ctx.rules.progression?.rarity3 ? 'common' : c.rarity;
}

/** Common, uncommon or rare for one reward slot. */
function rollTier(run: RunState, ctx: Ctx, kind: 'fight' | 'elite' | 'boss' | 'shop', track: boolean): Rarity {
  if (rollRare(run, ctx, kind, track)) return 'rare';
  const p = ctx.rules.progression;
  if (!p?.rarity3) return 'common';
  const u = p.uncommonChance[kind];
  // Conditional on not rare, so the rare odds (and pity) stay as they are.
  return weighted(run, [true, false], [u, 1 - u]) ? 'uncommon' : 'common';
}

/** Roll rare or not, applying and (on card rewards) updating the rare offset. */
function rollRare(run: RunState, ctx: Ctx, kind: 'fight' | 'elite' | 'boss' | 'shop', track: boolean): boolean {
  const pity = ctx.rules.rarePity;
  const base = ECONOMY.rareChance[kind];
  if (!pity || kind === 'boss') {
    const r = weighted(run, [true, false], [base, 1 - base]);
    if (pity && track && r) run.rareOffset = pity.start;
    return r;
  }
  const off = run.rareOffset ?? pity.start;
  const p = Math.min(1, Math.max(0, base + off));
  const r = weighted(run, [true, false], [p, 1 - p]);
  if (track) run.rareOffset = r ? pity.start : Math.min(pity.cap, off + pity.step);
  return r;
}

/**
 * rules.offerMode 'slots': one card per run Hour plus a flex slot, each
 * playable when taken (slack rules.rewardSlack). With one run Hour ('lead'
 * start), slots 2 and 3 show two different other Hours.
 */
export function rollSlots(run: RunState, ctx: Ctx, kind: 'fight' | 'elite' | 'boss'): string[] {
  const all = rewardPool(ctx);
  const ok = offerFilter(run, ctx, ctx.rules.rewardSlack);
  const hours = runHours(run, ctx);
  const out: string[] = [];
  const mono = (h: string) => (c: CardDef) => c.colors.length === 1 && c.colors[0] === h;
  const fill = (match: (c: CardDef) => boolean): boolean => {
    const tier = rollTier(run, ctx, kind, true);
    const cands = all.filter((c) => match(c) && ok(c) && !out.includes(c.id));
    const rares = cands.filter((c) => c.rarity === 'rare');
    const uncommons = cands.filter((c) => tierOf(c, ctx) === 'uncommon');
    const commons = cands.filter((c) => tierOf(c, ctx) === 'common');
    const pool = tier === 'rare' && rares.length ? rares : tier === 'uncommon' && uncommons.length ? uncommons : commons.length ? commons : uncommons.length ? uncommons : rares;
    if (!pool.length) return false;
    out.push(pick(run, pool).id);
    return true;
  };
  const anyHour = (c: CardDef) => c.colors.length > 0 && c.colors.every((x) => hours.includes(x));
  const extra = runMods(run).rewardCards ?? 0;
  const more = () => {
    for (let i = 0; i < extra; i++) fill(anyHour);
    return out;
  };
  if (hours.length === 1) {
    const lead = hours[0] as string;
    const others = shuffle(run, ctx.content.colors.map((c) => c.id).filter((c) => c !== lead));
    fill(mono(lead)) || fill(anyHour);
    let k = 0;
    while (out.length < ECONOMY.offers && k < others.length) fill(mono(others[k++] as string));
    return out;
  }
  const [a, b, ...rest] = hours as [string, string, ...string[]];
  // Crystal mana with a major Hour: two major slots and one minor slot.
  if (ctx.rules.mana === 'wheel' && ctx.rules.wheelSplit === 'major') {
    fill(mono(a)) || fill(anyHour);
    fill(mono(a)) || fill(anyHour);
    fill(mono(b)) || fill(anyHour);
    return more();
  }
  fill(mono(a)) || fill(anyHour);
  fill(mono(b)) || fill(anyHour);
  // Flex: a gold card of the run's Hours when one is playable, else a third
  // Hour, a Chorus card for 3+ Hour decks, or either Hour.
  const gold = (c: CardDef) => c.colors.length > 1 && c.colors.every((x) => hours.includes(x));
  const third = (c: CardDef) => (c.colors.length === 1 && rest.includes(c.colors[0] as string)) || (c.colors.length === 0 && rest.length > 0);
  const goldNow = ctx.rules.slotGoldChance >= 1 || weighted(run, [true, false], [ctx.rules.slotGoldChance, 1 - ctx.rules.slotGoldChance]);
  if (!(goldNow && all.some((c) => gold(c) && ok(c) && !out.includes(c.id)) && fill(gold))) {
    if (!(rest.length && fill(third))) fill(anyHour);
  }
  return more();
}

function buildShop(run: RunState, ctx: Ctx): ShopOffer[] {
  // Most of the shop is your Hours, up to one Attunement short (a deliberate
  // bet). Under thirdHour 'shopWild', one slot is a playable card from another
  // Hour: the way into a third. Otherwise the shop's Attune service is.
  const hours = runHours(run, ctx);
  const wildSlot = ctx.rules.thirdHour === 'shopWild';
  const mine = rollOffers(run, ctx, 'shop', ECONOMY.shopSize - (wildSlot ? 1 : 0), ctx.rules.shopSlack, { in: hours });
  const wild = wildSlot ? rollOffers(run, ctx, 'shop', 1, 0, { out: hours }) : [];
  const ids = [...mine, ...wild];
  return ids.map((id) => {
    const c = getCard(ctx.content, id);
    const t = tierOf(c, ctx);
    const base = t === 'rare' ? ECONOMY.price.rare : c.colors.length > 1 ? ECONOMY.price.gold : t === 'uncommon' ? ECONOMY.price.uncommon : ECONOMY.price.common;
    return { cardId: id, price: Math.round(base * (0.9 + 0.2 * (int(run, 0, 100) / 100))), sold: false };
  });
}

// ---------------------------------------------------------------------------
// Keepsakes and Kindle (rules.progression)
// ---------------------------------------------------------------------------

export function runMods(run: RunState): KeepMods {
  return run.keepsakes?.length ? sumMods(run.keepsakes) : {};
}

/** Id of the Kindled version of a card, or null (already Kindled or none). */
export function kindledIdOf(ctx: Ctx, id: string): string | null {
  if (id.endsWith('+')) return null;
  return ctx.content.kindled?.[`${id}+`] ? `${id}+` : null;
}

/** Deck indexes that can be Kindled. */
export function kindleTargets(run: RunState, ctx: Ctx): number[] {
  const out: number[] = [];
  run.deck.forEach((id, i) => {
    if (kindledIdOf(ctx, id)) out.push(i);
  });
  return out;
}

function kindleAt(run: RunState, ctx: Ctx, idx: number) {
  const id = run.deck[idx];
  const k = id ? kindledIdOf(ctx, id) : null;
  if (!k) throw new Error(`cannot Kindle deck index ${idx}`);
  run.deck[idx] = k;
  run.kindles = (run.kindles ?? 0) + 1;
}

/** Can this keepsake help this run right now? Offers never show dead keepsakes. */
export function keepsakeFits(run: RunState, ctx: Ctx, id: string): boolean {
  const k = keepsakeDef(id);
  const held = run.keepsakes ?? [];
  if (held.some((h) => h.split(':')[0] === k.id)) return false;
  if (k.hour && !run.colors.includes(k.hour)) return false;
  if (k.mana && k.mana !== ctx.rules.mana) return false;
  const p = ctx.rules.progression;
  if (k.id === 'crowned_hour' && !(p?.startGift || ctx.rules.majorGift)) return false;
  if (k.id === 'third_light' && (run.colors.length >= 3 || ctx.rules.thirdHour === 'none')) return false;
  if ((k.id === 'ember_heart' || k.id === 'iron_kettle') && !p?.kindle) return false;
  if (k.id === 'prism_shard') {
    const chorus = (c: CardDef) => [...c.effects, ...(c.charge?.effects ?? [])].some((e) => e.type === 'if' && 'chorus' in e.cond);
    if (!run.deck.some((d) => chorus(getCard(ctx.content, d)))) return false;
  }
  return true;
}

/**
 * Roll n different keepsakes. `weights` = [common, uncommon, rare] or 'boss'.
 * A rarity with nothing left falls back to the others.
 */
export function rollKeepsakes(
  run: RunState,
  ctx: Ctx,
  n: number,
  weights: [number, number, number] | 'boss',
  /** 'hour': only keepsakes tied to the run's Hours; 'neutral': only untied ones. */
  only?: 'hour' | 'neutral',
  exclude: readonly string[] = [],
): string[] {
  const out: string[] = [];
  const kindOk = (k: (typeof KEEPSAKES)[number]) => !only || (only === 'hour' ? !!k.hour : !k.hour);
  const free = (r: KeepRarity) =>
    KEEPSAKES.filter((k) => k.rarity === r && kindOk(k) && keepsakeFits(run, ctx, k.id) && ![...out, ...exclude].some((o) => o.split(':')[0] === k.id));
  for (let i = 0; i < n; i++) {
    let pool: typeof KEEPSAKES;
    if (weights === 'boss') pool = free('boss');
    else {
      const r = weighted(run, ['common', 'uncommon', 'rare'] as KeepRarity[], weights);
      pool = free(r);
      if (!pool.length) pool = [...free('common'), ...free('uncommon'), ...free('rare')];
    }
    if (!pool.length) break;
    const k = pick(run, pool);
    if (k.id === 'third_light') {
      const hs = ctx.content.colors.map((c) => c.id).filter((h) => !run.colors.includes(h));
      out.push(`third_light:${pick(run, hs)}`);
    } else out.push(k.id);
  }
  return out;
}

export function takeKeepsake(run: RunState, ctx: Ctx, id: string) {
  const k = keepsakeDef(id);
  (run.keepsakes ??= []).push(id);
  if (k.id === 'third_light') {
    const h = id.split(':')[1];
    if (h && !run.colors.includes(h)) run.colors.push(h);
  }
  if (k.take?.maxHp) {
    run.maxHp += k.take.maxHp;
    run.hp += k.take.maxHp;
  }
  for (let i = 0; i < (k.take?.kindle ?? 0); i++) {
    const t = kindleTargets(run, ctx);
    if (!t.length) break;
    kindleAt(run, ctx, pick(run, t));
  }
}
