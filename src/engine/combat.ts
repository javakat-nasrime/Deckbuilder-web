/**
 * Combat rules: one hero against 1-4 enemies with visible intents.
 *
 * Mana model:
 *  - Energy pays for cards and refills each turn.
 *  - Attunement is a hard gate per color, fixed for the combat and computed
 *    from the deck by the run layer (see attunement.ts).
 *  - Charge: each colored card played adds Charge of its colors. Charge pays
 *    optional riders and empties at end of turn, except where a color's
 *    quirk says otherwise.
 *  - Channel: a gated card may be discarded for Charge or a draw.
 *
 * Keywords follow "Five Hours: final colors and setting" (Keyword rules for
 * the engine): Wisp, Grow, Streak, Exposed, Toll, Fade, Wither, Foresee, Hold,
 * Stall/Steadfast, Ward, Riposte, Chorus.
 *
 * `step` mutates in place (fast path for the simulator). `applyAction` clones
 * first and is what UI code should call.
 */
import { meetsGate } from './attunement.js';
import { GIFTS, giftOf } from './gifts.js';
import { keepsakeDef, sumMods } from './keepsakes.js';
import { ANY, crystalCost, majorCrystals, offColorPips, crystalsForTurn, payCrystals, wheelWeights } from './crystals.js';
import { effectTarget, getCard, getEnemy, isTargeted } from './content.js';
import { int, next, pick, shuffle } from './rng.js';
import type { Ctx } from './rules.js';
import type {
  CardDef,
  CardInstance,
  ChargeQuirk,
  ColorId,
  ColorMap,
  CombatAction,
  CombatState,
  Condition,
  Effect,
  EnemyDef,
  EnemyState,
  Fighter,
  Scale,
  StatusId,
  TargetSpec,
} from './types.js';

export interface CombatSetup {
  deck: readonly string[];
  hp: number;
  maxHp: number;
  maxEnergy: number;
  attunement: ColorMap;
  enemies: readonly string[];
  seed: number;
  /** Act scaling for non-boss enemies: HP multiplier and starting strength. */
  enemyHpMult?: number;
  enemyStrength?: number;
  /** HP multiplier for bosses (rules.progression.enemyHp). */
  bossHpMult?: number;
  log?: boolean;
  /** rules.wheelSplit 'major': [major, minor]. */
  wheelHours?: ColorId[];
  /** Keepsakes held (rules.progression). */
  keepsakes?: readonly string[];
  /** Gift granted regardless of mana model (rules.progression.startGift). */
  gift?: ColorId;
  /** The run's Hours (Tinder Pouch). Defaults to wheelHours. */
  hours?: readonly ColorId[];
}

type Source = { kind: 'player' } | { kind: 'enemy'; uid: number; dmgMult: number };
const PLAYER: Source = { kind: 'player' };

/** Statuses that tick down by 1 at the end of their owner's turn. */
const DECAYING: StatusId[] = ['weak', 'exposed'];

export function createCombat(ctx: Ctx, setup: CombatSetup): CombatState {
  const s: CombatState = {
    rng: setup.seed >>> 0,
    turn: 0,
    phase: 'player',
    player: { hp: setup.hp, maxHp: setup.maxHp, block: 0, status: {} },
    wisps: [],
    lastWisp: -1,
    energy: 0,
    maxEnergy: setup.maxEnergy,
    attunement: { ...setup.attunement },
    charge: {},
    drawPile: [],
    hand: [],
    discardPile: [],
    fadedPile: [],
    enemies: [],
    pending: null,
    cardsPlayedThisTurn: 0,
    colorsPlayedThisTurn: [],
    channelsThisTurn: 0,
    nextUid: 1,
    stats: {
      turns: 0,
      cardsPlayed: 0,
      handCardTurns: 0,
      gatedCardTurns: 0,
      turnsWithGated: 0,
      channels: 0,
      chargeSpent: 0,
      damageTaken: 0,
    },
    logEnabled: setup.log ?? false,
    log: [],
  };
  if (ctx.rules.mana === 'wheel') {
    s.wheel = wheelWeights(setup.deck.map((id) => getCard(ctx.content, id)));
    s.crystals = [];
    s.minPip = ctx.rules.wheelMinPip;
    if (ctx.rules.wheelSplit === 'major' && setup.wheelHours?.length) {
      s.wheelHours = [...setup.wheelHours];
      if (ctx.rules.majorGift && GIFTS[s.wheelHours[0]!]) s.gift = s.wheelHours[0];
    }
  }
  if (setup.gift) s.gift = setup.gift;
  if (setup.keepsakes?.length) {
    s.keeps = [...setup.keepsakes];
    s.mods = sumMods(s.keeps);
    s.used = {};
    if (s.mods.crowned) s.crowned = true;
    if (s.mods.startExposed) s.player.status.exposed = s.mods.startExposed;
  }
  s.drawPile = setup.deck.map((defId) => ({ uid: s.nextUid++, defId }));
  shuffle(s, s.drawPile);
  for (const id of setup.enemies) {
    const def = getEnemy(ctx.content, id);
    const scaled = def.tier !== 'boss';
    const hp = Math.round(int(s, def.hp[0], def.hp[1]) * (scaled ? (setup.enemyHpMult ?? 1) : (setup.bossHpMult ?? 1)));
    const e: EnemyState = {
      uid: s.nextUid++,
      defId: id,
      hp,
      maxHp: hp,
      block: 0,
      status: { ...(def.startStatus ?? {}) },
      intent: 0,
      lastMove: -1,
      stalled: false,
    };
    const str = scaled ? (setup.enemyStrength ?? 0) : 0;
    if (str) e.status.strength = (e.status.strength ?? 0) + str;
    e.intent = def.pattern === 'cycle' ? int(s, 0, def.moves.length - 1) : chooseRandomMove(s, def.moves.length, -1);
    s.enemies.push(e);
  }
  const fightGift = giftOf(s.gift, s.crowned)?.fight;
  if (fightGift) resolveEffects(s, ctx, PLAYER, fightGift, undefined);
  startPlayerTurn(s, ctx);
  // Keepsakes act after the first draw, so Ward from them lasts into turn 2.
  for (const id of s.keeps ?? []) {
    const f = keepsakeDef(id).fight;
    if (f) resolveEffects(s, ctx, PLAYER, f, undefined);
  }
  const sc = s.mods?.startCharge ?? 0;
  if (sc) for (const h of setup.hours ?? setup.wheelHours ?? []) gainCharge(s, ctx, h, sc);
  return s;
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export function aliveEnemies(s: CombatState): EnemyState[] {
  return s.enemies.filter((e) => e.hp > 0);
}

export function frontEnemy(s: CombatState): EnemyState | undefined {
  return s.enemies.find((e) => e.hp > 0);
}

export function isSteadfast(def: EnemyDef): boolean {
  return def.steadfast ?? def.tier !== 'normal';
}

export function quirkColors(ctx: Ctx, q: ChargeQuirk): ColorId[] {
  return ctx.content.colors.filter((c) => c.quirk === q).map((c) => c.id);
}

function chargeCap(ctx: Ctx, color: ColorId): number {
  const persists = ctx.content.colors.find((c) => c.id === color)?.quirk === 'chargePersists';
  return persists ? ctx.rules.persistentChargeCap : ctx.rules.chargeCap;
}

function gainCharge(s: CombatState, ctx: Ctx, color: ColorId, n: number) {
  s.charge[color] = Math.min(chargeCap(ctx, color), (s.charge[color] ?? 0) + n);
}

/** Toll after keepsakes (Tithe Bowl). */
export function tollOf(s: CombatState, card: CardDef): number {
  return Math.max(0, (card.toll ?? 0) - (s.mods?.tollReduce ?? 0));
}

export type PlayCheck =
  | { ok: true }
  | { ok: false; reason: 'notInHand' | 'phase' | 'pending' | 'energy' | 'gate' | 'toll' | 'target' };

export function checkPlay(s: CombatState, ctx: Ctx, uid: number, target?: number): PlayCheck {
  if (s.phase !== 'player') return { ok: false, reason: 'phase' };
  if (s.pending) return { ok: false, reason: 'pending' };
  const inst = s.hand.find((c) => c.uid === uid);
  if (!inst) return { ok: false, reason: 'notInHand' };
  const card = getCard(ctx.content, inst.defId);
  if (!meetsGate(card, s.attunement) && !s.crystals) return { ok: false, reason: 'gate' };
  if (costNow(s, card) > s.energy) return { ok: false, reason: 'energy' };
  if (tollOf(s, card) && s.player.hp <= tollOf(s, card)) return { ok: false, reason: 'toll' };
  if (isTargeted(card)) {
    const t = s.enemies.find((e) => e.uid === target);
    if (!t || t.hp <= 0) return { ok: false, reason: 'target' };
  }
  return { ok: true };
}

/** What the card costs right now: its cost, or with crystals, plus 1 per off-colour pip. */
export function costNow(s: CombatState, card: CardDef): number {
  return s.crystals ? crystalCost(s.crystals, card, s.minPip ?? 1) : card.cost;
}

export function isGated(s: CombatState, ctx: Ctx, inst: CardInstance): boolean {
  if (s.crystals) return false;
  return !meetsGate(getCard(ctx.content, inst.defId), s.attunement);
}

export function canChannel(s: CombatState, ctx: Ctx, uid: number): boolean {
  if (s.phase !== 'player' || s.pending || s.channelsThisTurn >= ctx.rules.channelPerTurn) return false;
  const inst = s.hand.find((c) => c.uid === uid);
  return !!inst && isGated(s, ctx, inst);
}

/**
 * How a card's rider would be paid right now: Charge taken and HP paid
 * (hpForCharge quirk), or null if it cannot be paid.
 */
export function riderPayment(s: CombatState, ctx: Ctx, card: CardDef): { charge: number; hp: number } | null {
  const r = card.charge;
  if (!r) return null;
  let pool = s.charge[r.color] ?? 0;
  if (ctx.rules.chargeSelfFunds && card.colors.includes(r.color)) pool = Math.min(chargeCap(ctx, r.color), pool + ctx.rules.chargePerPlay);
  if (pool >= r.cost) return { charge: r.cost, hp: 0 };
  const missing = r.cost - pool;
  const hpQuirk = ctx.content.colors.find((c) => c.id === r.color)?.quirk === 'hpForCharge';
  if (!hpQuirk) return null;
  const hp = 2 * missing;
  if (s.player.hp <= hp + tollOf(s, card)) return null;
  return { charge: pool, hp };
}

/**
 * Legal actions in the current state. While a Foresee is pending, returns
 * only the default resolution (keep everything in order); bots and UI build
 * their own `foresee` actions.
 */
export function legalActions(s: CombatState, ctx: Ctx): CombatAction[] {
  if (s.phase !== 'player') return [];
  if (s.pending) return [{ type: 'foresee', discard: [], top: s.pending.cards.map((c) => c.uid) }];
  const out: CombatAction[] = [];
  const targets = aliveEnemies(s).map((e) => e.uid);
  const seen = new Set<string>();
  for (const inst of s.hand) {
    // Identical cards give identical options; list them once.
    if (seen.has(inst.defId)) continue;
    seen.add(inst.defId);
    const card = getCard(ctx.content, inst.defId);
    if (isGated(s, ctx, inst)) {
      if (canChannel(s, ctx, inst.uid)) {
        out.push({ type: 'channel', uid: inst.uid, mode: 'charge' });
        out.push({ type: 'channel', uid: inst.uid, mode: 'draw' });
      }
      continue;
    }
    if (costNow(s, card) > s.energy) continue;
    if (tollOf(s, card) && s.player.hp <= tollOf(s, card)) continue;
    const chargeOpts = riderPayment(s, ctx, card) ? [false, true] : [false];
    for (const useCharge of chargeOpts) {
      if (isTargeted(card)) for (const t of targets) out.push({ type: 'play', uid: inst.uid, target: t, useCharge });
      else out.push({ type: 'play', uid: inst.uid, useCharge });
    }
  }
  out.push({ type: 'endTurn' });
  return out;
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export function applyAction(s: CombatState, ctx: Ctx, action: CombatAction): CombatState {
  const copy = structuredClone(s);
  step(copy, ctx, action);
  return copy;
}

/** Apply an action in place. Throws on an illegal action. */
export function step(s: CombatState, ctx: Ctx, action: CombatAction): void {
  if (s.phase !== 'player') throw new Error(`combat is over (${s.phase})`);
  if (s.pending && action.type !== 'foresee') throw new Error('a Foresee choice is pending');
  switch (action.type) {
    case 'play':
      return playCard(s, ctx, action.uid, action.target, action.useCharge ?? false);
    case 'channel':
      return channel(s, ctx, action.uid, action.mode);
    case 'foresee':
      return resolveForesee(s, ctx, action.discard, action.top);
    case 'endTurn':
      return endTurn(s, ctx);
  }
}

function playCard(s: CombatState, ctx: Ctx, uid: number, target: number | undefined, useCharge: boolean) {
  const chk = checkPlay(s, ctx, uid, target);
  if (!chk.ok) throw new Error(`cannot play ${uid}: ${chk.reason}`);
  const idx = s.hand.findIndex((c) => c.uid === uid);
  const inst = s.hand[idx] as CardInstance;
  const card = getCard(ctx.content, inst.defId);
  const pay = useCharge ? riderPayment(s, ctx, card) : null;
  if (useCharge && !pay) throw new Error(`cannot pay the rider of ${card.id}`);

  if (s.crystals) {
    s.stats.offColorPips = (s.stats.offColorPips ?? 0) + offColorPips(s.crystals, card, s.minPip ?? 1);
    s.crystals = payCrystals(s.crystals, card, s.minPip ?? 1);
    s.energy = s.crystals.length;
  } else s.energy -= card.cost;
  s.hand.splice(idx, 1);
  if (tollOf(s, card)) loseHpOf(s, s.player, tollOf(s, card));
  log(s, `Play ${card.name}${pay ? ' (rider)' : ''}`);

  const extra = card.kindled ? (s.mods?.kindledCharge ?? 0) : 0;
  const gain = () => {
    for (const c of card.colors) gainCharge(s, ctx, c, ctx.rules.chargePerPlay + extra);
  };
  if (ctx.rules.chargeSelfFunds) gain();
  if (pay && card.charge) {
    s.charge[card.charge.color] = (s.charge[card.charge.color] ?? 0) - pay.charge;
    if (pay.hp) loseHpOf(s, s.player, pay.hp);
    s.stats.chargeSpent += card.charge.cost;
  }
  if (!ctx.rules.chargeSelfFunds) gain();

  s.cardsPlayedThisTurn += s.cardsPlayedThisTurn === 0 ? 1 + (s.mods?.streakHead ?? 0) : 1;
  s.stats.cardsPlayed++;
  if (s.mods?.zenithEnergy && s.used && !s.used.zenith && s.cardsPlayedThisTurn >= 4) {
    s.used.zenith = true;
    gainEnergy(s, 1);
  }
  if (card.type === 'attack' && s.mods?.firstAttack && s.used && !s.used.firstAttack) {
    s.used.firstAttack = true;
    s.used.bonus = s.mods.firstAttack;
  }
  for (const c of card.colors) if (!s.colorsPlayedThisTurn.includes(c)) s.colorsPlayedThisTurn.push(c);
  for (const e of aliveEnemies(s)) if (e.status.bristle) e.block += e.status.bristle;

  const effects = pay && card.charge ? [...card.effects, ...card.charge.effects] : card.effects;
  const dest = card.fade || card.type === 'power' ? 'faded' : 'discard';
  runCardEffects(s, ctx, effects, target, inst, dest);
}

/** Resolve a card's effects; may suspend on Foresee. Places the card when done. */
function runCardEffects(
  s: CombatState,
  ctx: Ctx,
  effects: readonly Effect[],
  target: number | undefined,
  inst: CardInstance,
  dest: 'discard' | 'faded',
) {
  for (let i = 0; i < effects.length; i++) {
    const e = effects[i] as Effect;
    if (e.type === 'foresee') {
      const n = Math.min(e.n + (s.mods?.foreseeBonus ?? 0), s.drawPile.length);
      if (n === 0) continue;
      const cards = s.drawPile.splice(s.drawPile.length - n, n).reverse(); // [0] = top
      s.pending = { type: 'foresee', cards, rest: effects.slice(i + 1), target, card: inst, cardDest: dest };
      return;
    }
    resolveEffects(s, ctx, PLAYER, [e], target);
    if (s.phase !== 'player') break;
  }
  (dest === 'faded' ? s.fadedPile : s.discardPile).push(inst);
  if (s.used) s.used.bonus = 0;
  if (dest === 'faded' && s.mods?.fadeBlock && getCard(ctx.content, inst.defId).fade) s.player.block += s.mods.fadeBlock;
  checkEnd(s);
}

function resolveForesee(s: CombatState, ctx: Ctx, discard: number[], top: number[]) {
  const p = s.pending;
  if (!p) throw new Error('no Foresee pending');
  const byUid = new Map(p.cards.map((c) => [c.uid, c]));
  const used = new Set<number>();
  for (const uid of [...discard, ...top]) {
    if (!byUid.has(uid) || used.has(uid)) throw new Error(`bad Foresee choice ${uid}`);
    used.add(uid);
  }
  // Unmentioned cards go back in their original order, under the chosen top.
  const rest = p.cards.filter((c) => !used.has(c.uid));
  const order = [...top.map((u) => byUid.get(u) as CardInstance), ...rest];
  for (let i = order.length - 1; i >= 0; i--) s.drawPile.push(order[i] as CardInstance);
  for (const uid of discard) s.discardPile.push(byUid.get(uid) as CardInstance);
  s.pending = null;
  if (s.mods?.foreseeDraw) draw(s, ctx, s.mods.foreseeDraw);
  runCardEffects(s, ctx, p.rest, p.target, p.card, p.cardDest);
}

function channel(s: CombatState, ctx: Ctx, uid: number, mode: 'charge' | 'draw') {
  if (!canChannel(s, ctx, uid)) throw new Error(`cannot channel ${uid}`);
  const idx = s.hand.findIndex((c) => c.uid === uid);
  const inst = s.hand[idx] as CardInstance;
  const card = getCard(ctx.content, inst.defId);
  s.hand.splice(idx, 1);
  s.discardPile.push(inst);
  s.channelsThisTurn++;
  s.stats.channels++;
  if (mode === 'charge') {
    const c = card.colors[0];
    if (c) gainCharge(s, ctx, c, ctx.rules.channelCharge);
  } else {
    draw(s, ctx, 1);
  }
  log(s, `Channel ${card.name} for ${mode}`);
}

function endTurn(s: CombatState, ctx: Ctx) {
  s.stats.crystalsWasted = (s.stats.crystalsWasted ?? 0) + s.energy;
  // 1. Wisps strike the front enemy.
  for (const w of s.wisps) {
    const f = frontEnemy(s);
    if (!f) break;
    hit(s, null, f, w.power, false, 1);
  }
  // 2. Charge quirks, in the order the spec fixes: damage, Block, then empty.
  // Noon and Vigil convert leftover Charge at 1 per `quirkChargeDivisor`.
  const conv = (c: string) => Math.floor((s.charge[c] ?? 0) / ctx.rules.quirkChargeDivisor);
  if (s.mods?.bankCharge) {
    // Banked Coals: all Charge carries over, capped, and no quirk converts it.
    for (const c of Object.keys(s.charge)) s.charge[c] = Math.min(ctx.rules.persistentChargeCap, s.charge[c] ?? 0);
  } else {
    for (const c of quirkColors(ctx, 'chargeToDamage')) {
      const n = conv(c);
      const f = frontEnemy(s);
      if (n > 0 && f) hit(s, null, f, n, false, 1);
    }
    for (const c of quirkColors(ctx, 'chargeToBlock')) s.player.block += conv(c);
    const keep = new Set(quirkColors(ctx, 'chargePersists'));
    for (const c of Object.keys(s.charge)) if (!keep.has(c)) delete s.charge[c];
  }

  // 3. Discard the hand, except Hold cards.
  const kept: CardInstance[] = [];
  for (const inst of s.hand) (getCard(ctx.content, inst.defId).hold ? kept : s.discardPile).push(inst);
  s.hand = kept;
  endOfOwnTurn(s, s.player);
  if (checkEnd(s)) return;

  // 4. Enemy turns.
  for (const e of s.enemies) {
    if (e.hp <= 0) continue;
    startOfOwnTurn(e);
    const def = getEnemy(ctx.content, e.defId);
    const move = def.moves[e.intent];
    let acted = true;
    let dmgMult = 1;
    if (e.stalled) {
      e.stalled = false;
      if (isSteadfast(def)) dmgMult = 0.5;
      else acted = false;
    }
    if (acted && move) {
      log(s, `${def.name}: ${move.name}`);
      resolveEffects(s, ctx, { kind: 'enemy', uid: e.uid, dmgMult }, move.effects, undefined);
    } else log(s, `${def.name} is Stalled`);
    if (e.hp > 0) endOfOwnTurn(s, e);
    if (acted) {
      e.lastMove = e.intent;
      e.intent = def.pattern === 'cycle' ? (e.intent + 1) % def.moves.length : chooseRandomMove(s, def.moves.length, e.lastMove);
    }
    if (s.player.hp <= 0) break;
  }
  if (checkEnd(s)) return;
  startPlayerTurn(s, ctx);
}

function startPlayerTurn(s: CombatState, ctx: Ctx) {
  s.turn++;
  s.stats.turns++;
  startOfOwnTurn(s.player);
  const turnGift = giftOf(s.gift, s.crowned)?.turn;
  if (turnGift) resolveEffects(s, ctx, PLAYER, turnGift, undefined);
  if (s.used) s.used.zenith = false;
  for (const id of s.keeps ?? []) {
    const k = keepsakeDef(id);
    if (k.turn) resolveEffects(s, ctx, PLAYER, k.turn, undefined);
    if (k.turnNoWisp && s.wisps.length === 0) resolveEffects(s, ctx, PLAYER, k.turnNoWisp, undefined);
  }
  const allGrow = s.player.status.wispGrowth ?? 0;
  for (const w of s.wisps) w.power += w.grow + allGrow;
  for (const c of quirkColors(ctx, 'chargePerWisp')) if (s.wisps.length) gainCharge(s, ctx, c, s.wisps.length);
  s.energy = s.maxEnergy;
  if (s.crystals && s.wheel) {
    const wild = Math.min(ctx.rules.wheelWild, s.maxEnergy);
    const colored = s.wheelHours ? majorCrystals(s.wheelHours[0]!, s.wheelHours[1], s.maxEnergy - wild) : crystalsForTurn(s.wheel, s.maxEnergy - wild, s.turn);
    s.crystals = [...colored, ...Array.from({ length: wild }, () => ANY)];
    s.energy = s.crystals.length;
  }
  const big = !!s.mods?.everyThird && s.turn % 3 === 0;
  if (big) gainEnergy(s, 1);
  s.cardsPlayedThisTurn = 0;
  s.colorsPlayedThisTurn = [];
  s.channelsThisTurn = 0;
  draw(s, ctx, ctx.rules.handSize + (big ? 1 : 0));
  let gated = 0;
  for (const inst of s.hand) if (isGated(s, ctx, inst)) gated++;
  s.stats.handCardTurns += s.hand.length;
  s.stats.gatedCardTurns += gated;
  if (gated > 0) s.stats.turnsWithGated++;
}

function gainEnergy(s: CombatState, n: number) {
  s.energy += n;
  if (s.crystals) for (let i = 0; i < n; i++) s.crystals.push(ANY);
}

function startOfOwnTurn(f: Fighter) {
  if ((f.status.ward ?? 0) > 0) delete f.status.ward;
  else f.block = 0;
  delete f.status.riposte;
}

function endOfOwnTurn(s: CombatState, f: Fighter) {
  const w = f.status.wither ?? 0;
  if (w > 0) {
    loseHpOf(s, f, w);
    addStatus(f, 'wither', -1);
  }
  if (f.hp > 0 && f.status.regen) f.hp = Math.min(f.maxHp, f.hp + f.status.regen);
  for (const st of DECAYING) if (f.status[st]) addStatus(f, st, -1);
}

// ---------------------------------------------------------------------------
// Effects
// ---------------------------------------------------------------------------

function fighterOf(s: CombatState, src: Source): Fighter | undefined {
  return src.kind === 'player' ? s.player : s.enemies.find((e) => e.uid === src.uid);
}

function resolveTargets(s: CombatState, src: Source, spec: TargetSpec, chosen: number | undefined): Fighter[] {
  if (spec === 'self') {
    const f = fighterOf(s, src);
    return f && f.hp > 0 ? [f] : [];
  }
  if (src.kind === 'enemy') return s.player.hp > 0 ? [s.player] : [];
  const alive = aliveEnemies(s);
  if (spec === 'allFoes') return alive;
  if (spec === 'randomFoe') return alive.length ? [pick(s, alive)] : [];
  if (spec === 'front') return alive.slice(0, 1);
  const t = alive.find((e) => e.uid === chosen);
  return t ? [t] : [];
}

function scaleValue(s: CombatState, src: Fighter, target: Fighter | undefined, sc: Scale): number {
  let v = 0;
  switch (sc.per) {
    case 'block':
      v = src.block;
      break;
    case 'cardsPlayed':
      v = s.cardsPlayedThisTurn; // includes the card being played, like Streak
      break;
    case 'handSize':
      v = s.hand.length;
      break;
    case 'missingHp':
      v = src.maxHp - src.hp;
      break;
    case 'wisps':
      v = s.wisps.length;
      break;
    case 'wispPower':
      v = s.wisps.reduce((a, w) => a + w.power, 0);
      break;
    case 'targetWither':
      v = target?.status.wither ?? 0;
      break;
  }
  return Math.floor(v * sc.mult);
}

function checkCond(s: CombatState, c: Condition): boolean {
  if ('streak' in c) return s.cardsPlayedThisTurn >= c.streak;
  if ('chorus' in c) return s.colorsPlayedThisTurn.length + (s.mods?.chorusBonus ?? 0) >= c.chorus;
  return s.wisps.length > 0;
}

export function resolveEffects(s: CombatState, ctx: Ctx, src: Source, effects: readonly Effect[], chosen: number | undefined): void {
  for (const e of effects) {
    if (s.player.hp <= 0 || aliveEnemies(s).length === 0) break;
    const self = fighterOf(s, src);
    if (!self || self.hp <= 0) return;
    const mult = src.kind === 'enemy' ? src.dmgMult : 1;
    switch (e.type) {
      case 'damage': {
        const spec = effectTarget(e) ?? 'target';
        const times = e.times ?? 1;
        for (let i = 0; i < times; i++) {
          for (const t of resolveTargets(s, src, spec, chosen)) {
            let base = e.amount + (e.scale ? scaleValue(s, self, t, e.scale) : 0);
            if (src.kind === 'player' && s.used?.bonus) {
              base += s.used.bonus;
              s.used.bonus = 0;
            }
            hit(s, self, t, base, e.pierce ?? false, mult);
          }
          if (s.player.hp <= 0) return;
        }
        // Enemy area attacks also hit Wisps, once per move however many hits it has.
        if (src.kind === 'enemy' && spec === 'allFoes') hitWisps(s, self, e.amount, mult);
        break;
      }
      case 'block': {
        const amt = e.amount + (e.scale ? scaleValue(s, self, undefined, e.scale) : 0);
        self.block += Math.max(0, amt);
        break;
      }
      case 'status': {
        const spec = effectTarget(e) ?? 'target';
        let n = e.stacks;
        if (src.kind === 'player' && s.mods) {
          if (e.status === 'wither' && spec !== 'self') n += s.mods.witherBonus ?? 0;
          if (e.status === 'exposed' && spec !== 'self') n += s.mods.exposedBonus ?? 0;
          if (e.status === 'ward' && s.mods.wardBlock) s.player.block += s.mods.wardBlock;
        }
        for (const t of resolveTargets(s, src, spec, chosen)) addStatus(t, e.status, n);
        break;
      }
      case 'draw':
        if (src.kind === 'player') draw(s, ctx, e.n);
        break;
      case 'energy':
        if (src.kind === 'player') {
          s.energy += e.n;
          if (s.crystals) for (let i = 0; i < e.n; i++) s.crystals.push(ANY);
        }
        break;
      case 'heal':
        self.hp = Math.min(self.maxHp, self.hp + e.n);
        break;
      case 'loseHp':
        loseHpOf(s, self, e.n);
        break;
      case 'charge':
        if (src.kind === 'player') gainCharge(s, ctx, e.color, e.n);
        break;
      case 'summon':
        if (src.kind === 'player') summon(s, e.power + (s.mods?.summonBonus ?? 0), e.grow ?? 0);
        break;
      case 'growWisps':
        for (const w of s.wisps) w.power += e.n;
        break;
      case 'growLast': {
        const w = s.wisps[s.lastWisp];
        if (w) w.grow += e.n;
        break;
      }
      case 'foresee':
        // Cards suspend on Foresee in runCardEffects; nested Foresee is rejected by validateContent.
        break;
      case 'stall':
        if (src.kind === 'player') {
          for (const t of resolveTargets(s, src, effectTarget(e) ?? 'target', chosen)) (t as EnemyState).stalled = true;
          if (s.mods?.stallDraw) draw(s, ctx, s.mods.stallDraw);
          if (s.mods?.stallBlock) s.player.block += s.mods.stallBlock;
        }
        break;
      case 'if':
        if (checkCond(s, e.cond)) resolveEffects(s, ctx, src, e.effects, chosen);
        break;
    }
  }
  checkEnd(s);
}

function summon(s: CombatState, power: number, grow: number) {
  if (s.wisps.length < 3) {
    s.wisps.push({ power, grow });
    s.lastWisp = s.wisps.length - 1;
    return;
  }
  let wi = 0;
  s.wisps.forEach((w, i) => {
    if (w.power < (s.wisps[wi] as (typeof s.wisps)[number]).power) wi = i;
  });
  const weakest = s.wisps[wi] as (typeof s.wisps)[number];
  weakest.power += power;
  weakest.grow += grow;
  s.lastWisp = wi;
}

/**
 * Damage one attack hit would deal before Block.
 * `src` null = no attacker (Wisps, Charge quirks, Riposte): no strength or weak.
 */
export function hitDamage(src: Fighter | null, target: Fighter, base: number, mult = 1): number {
  let d = base + (src?.status.strength ?? 0);
  if (src && (src.status.weak ?? 0) > 0) d = Math.floor(d * 0.75);
  if (mult !== 1) d = Math.floor(d * mult);
  if ((target.status.exposed ?? 0) > 0) d = Math.floor(d * 1.5);
  return Math.max(0, d);
}

function hit(s: CombatState, src: Fighter | null, target: Fighter, base: number, pierce: boolean, mult: number) {
  // Moon Almanac: a Stalled enemy takes 50% more damage.
  const vuln = s.mods?.stalledVuln && target !== s.player && (target as EnemyState).stalled ? 1.5 : 1;
  takeDamage(s, target, Math.floor(hitDamage(src, target, base, mult) * vuln), pierce);
  // Riposte: the player answers each enemy hit.
  const rip = target.status.riposte ?? 0;
  if (target === s.player && src && src !== s.player && rip > 0 && src.hp > 0) {
    const d = hitDamage(null, src, rip);
    takeDamage(s, src, d, false);
    if (s.mods?.riposteBlock) s.player.block += d;
  }
}

function hitWisps(s: CombatState, src: Fighter, base: number, mult: number) {
  if (!s.wisps.length) return;
  const d = hitDamage(src, { hp: 0, maxHp: 0, block: 0, status: {} }, base, mult);
  for (const w of s.wisps) w.power -= d;
  const last = s.wisps[s.lastWisp];
  const before = s.wisps.length;
  s.wisps = s.wisps.filter((w) => w.power > 0);
  if (s.mods?.wispDeathBlock) s.player.block += s.mods.wispDeathBlock * (before - s.wisps.length);
  s.lastWisp = last ? s.wisps.indexOf(last) : -1;
}

function takeDamage(s: CombatState, f: Fighter, d: number, pierce: boolean) {
  const absorbed = pierce ? 0 : Math.min(f.block, d);
  f.block -= absorbed;
  const lost = d - absorbed;
  const was = f.hp;
  f.hp -= lost;
  if (f === s.player) s.stats.damageTaken += lost;
  afterHpLoss(s, f, was);
}

function loseHpOf(s: CombatState, f: Fighter, n: number) {
  const was = f.hp;
  f.hp -= n;
  if (f === s.player) s.stats.damageTaken += n;
  afterHpLoss(s, f, was);
}

/** Keepsakes that watch HP: Oil Flask (player), Last Ember (enemy deaths). */
function afterHpLoss(s: CombatState, f: Fighter, was: number) {
  const m = s.mods;
  if (!m) return;
  if (f === s.player) {
    if (m.lowHpBlock && s.used && !s.used.lowHp && f.hp > 0 && f.hp * 2 < f.maxHp && was * 2 >= f.maxHp) {
      s.used.lowHp = true;
      f.block += m.lowHpBlock;
    }
    return;
  }
  if (m.witherTransfer && was > 0 && f.hp <= 0 && (f.status.wither ?? 0) > 0) {
    const to = s.enemies.find((e) => e !== f && e.hp > 0);
    if (to) addStatus(to, 'wither', f.status.wither ?? 0);
    delete f.status.wither;
  }
}

function addStatus(f: Fighter, st: StatusId, n: number) {
  const v = (f.status[st] ?? 0) + n;
  if (v <= 0) delete f.status[st];
  else f.status[st] = v;
}

function draw(s: CombatState, ctx: Ctx, n: number) {
  for (let i = 0; i < n; i++) {
    if (s.drawPile.length === 0) {
      if (s.discardPile.length === 0) return;
      s.drawPile = shuffle(s, s.discardPile);
      s.discardPile = [];
    }
    const c = s.drawPile.pop() as CardInstance;
    if (s.hand.length >= ctx.rules.maxHandSize) s.discardPile.push(c);
    else s.hand.push(c);
  }
}

function chooseRandomMove(s: CombatState, n: number, last: number): number {
  if (n <= 1) return 0;
  let m = Math.floor(next(s) * (n - 1));
  if (m >= last && last >= 0) m++;
  return m;
}

function checkEnd(s: CombatState): boolean {
  if (s.phase !== 'player') return true;
  if (s.player.hp <= 0) {
    s.phase = 'lost';
    s.pending = null;
    return true;
  }
  if (aliveEnemies(s).length === 0) {
    s.phase = 'won';
    s.pending = null;
    return true;
  }
  return false;
}

function log(s: CombatState, msg: string) {
  if (s.logEnabled) s.log.push(`T${s.turn}: ${msg}`);
}

// ---------------------------------------------------------------------------
// Intent display
// ---------------------------------------------------------------------------

export interface IntentSummary {
  name: string;
  /** Damage per hit after strength/weak, the player's Exposed and any Stall. */
  damage: number;
  hits: number;
  /** Hits all targets (the player and every Wisp). */
  area: boolean;
  pierce: boolean;
  block: number;
  debuffs: StatusId[];
  buffs: StatusId[];
  /** Will skip this action (Stalled, not Steadfast). */
  skipped: boolean;
}

export function intentOf(s: CombatState, ctx: Ctx, e: EnemyState): IntentSummary {
  const def = getEnemy(ctx.content, e.defId);
  const move = def.moves[e.intent];
  const skipped = e.stalled && !isSteadfast(def);
  const mult = e.stalled && isSteadfast(def) ? 0.5 : 1;
  const out: IntentSummary = { name: move?.name ?? '?', damage: 0, hits: 0, area: false, pierce: false, block: 0, debuffs: [], buffs: [], skipped };
  const walk = (effs: readonly Effect[]) => {
    for (const eff of effs) {
      if (eff.type === 'damage') {
        out.damage = hitDamage(e, s.player, eff.amount, mult);
        out.hits += eff.times ?? 1;
        if (eff.target === 'allFoes') out.area = true;
        if (eff.pierce) out.pierce = true;
      } else if (eff.type === 'block') out.block += eff.amount;
      else if (eff.type === 'status') (effectTarget(eff) === 'self' ? out.buffs : out.debuffs).push(eff.status);
      else if (eff.type === 'if') walk(eff.effects);
    }
  };
  walk(move?.effects ?? []);
  return out;
}

/** Total damage all enemies intend to deal the player next enemy turn, before Block. */
export function incomingDamage(s: CombatState, ctx: Ctx): number {
  let total = 0;
  for (const e of aliveEnemies(s)) {
    const i = intentOf(s, ctx, e);
    if (!i.skipped) total += i.damage * i.hits;
  }
  return total;
}
