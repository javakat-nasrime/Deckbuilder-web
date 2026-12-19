/**
 * Core data types for the rules engine.
 *
 * Everything in here is plain serializable data (no classes, no functions) so
 * that a whole run can be saved as JSON and replayed from a seed.
 */

/** Color ids are content-defined strings (see src/content/colors.ts). */
export type ColorId = string;

export type Rarity = 'basic' | 'common' | 'uncommon' | 'rare';

export type CardType = 'attack' | 'skill' | 'power';

/** Per-color numbers, e.g. requirements, Attunement, Charge. Missing key = 0. */
export type ColorMap = Partial<Record<ColorId, number>>;

/**
 * Engine-level color rules. Each color in content names one quirk; the engine
 * implements the quirk, content decides which color has it.
 */
export type ChargeQuirk =
  /** Start of turn (after Grow): gain 1 Charge of this color per Wisp. */
  | 'chargePerWisp'
  /** End of turn: every rules.quirkChargeDivisor unspent Charge of this color deal 1 damage to the front enemy. */
  | 'chargeToDamage'
  /** Paying this color's Charge cost: 2 HP may stand in for each missing Charge. */
  | 'hpForCharge'
  /** This color's Charge does not empty at end of turn (capped by persistentChargeCap). */
  | 'chargePersists'
  /** End of turn: every rules.quirkChargeDivisor unspent Charge of this color give 1 Block. */
  | 'chargeToBlock';

export type StatusId =
  | 'strength' // +N damage per attack hit
  | 'weak' // deals 25% less attack damage; decays at end of own turn
  | 'exposed' // takes 50% more damage from attacks, Wisps, Riposte; decays at end of own turn
  | 'wither' // loses N HP at end of own turn (ignores Block), then N-1
  | 'riposte' // each time an enemy hits you, deal N to it; cleared at start of own turn
  | 'ward' // Block is kept at start of own turn; then ward is removed
  | 'wispGrowth' // start of own turn: every Wisp gains N power
  | 'regen' // heals N at end of own turn (enemy trait)
  | 'bristle'; // gains N Block each time the player plays a card (enemy trait)

/**
 * Who an effect hits, relative to the source.
 * For the player, `target` is the chosen enemy; for an enemy it is the player.
 * `front` is the first living enemy.
 */
export type TargetSpec = 'target' | 'allFoes' | 'randomFoe' | 'front' | 'self';

/** Quantities that a scaled effect can read. */
export type ScaleSource =
  | 'block' // source's current Block
  | 'cardsPlayed' // cards played this turn, counting the current card
  | 'handSize' // cards in hand after this card leaves
  | 'missingHp' // source max HP - HP
  | 'wisps' // number of Wisps
  | 'wispPower' // total Wisp power
  | 'targetWither'; // Wither on the target

export interface Scale {
  per: ScaleSource;
  /** Added amount = floor(value * mult). */
  mult: number;
}

export type Condition =
  /** Streak N: this is at least the Nth card played this turn, counting itself. */
  | { streak: number }
  /** Chorus N: cards of at least N different colors played this turn (colorless excluded). */
  | { chorus: number }
  | { hasWisp: true };

export type Effect =
  | { type: 'damage'; amount: number; times?: number; target?: TargetSpec; scale?: Scale; pierce?: boolean }
  | { type: 'block'; amount: number; scale?: Scale }
  | { type: 'status'; status: StatusId; stacks: number; target?: TargetSpec }
  | { type: 'draw'; n: number }
  | { type: 'energy'; n: number }
  | { type: 'heal'; n: number }
  | { type: 'loseHp'; n: number }
  | { type: 'charge'; color: ColorId; n: number }
  /** Summon a Wisp with this power (HP = power). */
  | { type: 'summon'; power: number; grow?: number }
  /** Every Wisp gains n power. */
  | { type: 'growWisps'; n: number }
  /** The Wisp most recently summoned (or grown by a 4th summon) gains Grow n. */
  | { type: 'growLast'; n: number }
  /** Look at the top n cards; discard any, reorder the rest (player choice). */
  | { type: 'foresee'; n: number }
  /** Target skips its next action (Steadfast: its next action deals half damage). */
  | { type: 'stall'; target?: TargetSpec }
  | { type: 'if'; cond: Condition; effects: Effect[] };

export interface ChargeRider {
  /** "<Color> N: effect". Paid from that color's Charge. */
  color: ColorId;
  cost: number;
  effects: Effect[];
}

export interface CardDef {
  id: string;
  name: string;
  /** Empty for colorless cards. Two entries for gold cards. */
  colors: ColorId[];
  rarity: Rarity;
  type: CardType;
  /** Energy cost. */
  cost: number;
  /** Hard gate: minimum Attunement per color to play the card. */
  req: ColorMap;
  /**
   * Attunement pips this card contributes per color while it is in the deck.
   * Defaults by rarity (basic 0, common 1, rare 2) for each of `colors`.
   */
  pips?: ColorMap;
  effects: Effect[];
  /** Optional rider paid with Charge when the card is played. */
  charge?: ChargeRider;
  /** Toll N: lose N HP when played; unplayable at N HP or less. */
  toll?: number;
  /** Fade: leaves the deck for the rest of combat after resolving. */
  fade?: boolean;
  /** Hold: stays in hand at end of turn. */
  hold?: boolean;
  /** Needs a chosen enemy target. Derived from effects if omitted. */
  targeted?: boolean;
  text: string;
  /** Rough card strength for the drafting bot (1-10). Not shown to players. */
  rating: number;
  /** Kindled (upgraded) copy: id is `${base}+`. See src/content/kindle.ts. */
  kindled?: boolean;
  /** Kindled copies: the id of the card they upgrade. */
  base?: string;
}

export interface EnemyMove {
  id: string;
  name: string;
  effects: Effect[];
}

export interface EnemyDef {
  id: string;
  name: string;
  hp: [number, number];
  moves: EnemyMove[];
  /**
   * Move selection. 'cycle' walks the list in order (starting at a random
   * index); 'random' picks uniformly without repeating the previous move.
   */
  pattern: 'cycle' | 'random';
  tier: 'normal' | 'elite' | 'boss';
  /** Stall halves damage instead of skipping. Defaults to true for elites and bosses. */
  steadfast?: boolean;
  /** Statuses the enemy starts combat with. */
  startStatus?: Partial<Record<StatusId, number>>;
}

// ---------------------------------------------------------------------------
// Runtime state
// ---------------------------------------------------------------------------

export interface CardInstance {
  uid: number;
  defId: string;
}

/** Keepsake (relic) numbers summed over the keepsakes a run holds. See keepsakes.ts. */
export interface KeepMods {
  summonBonus?: number;
  witherBonus?: number;
  exposedBonus?: number;
  tollReduce?: number;
  foreseeBonus?: number;
  /** The first card each turn counts this many extra cards played. */
  streakHead?: number;
  chorusBonus?: number;
  wardBlock?: number;
  riposteBlock?: number;
  fadeBlock?: number;
  firstAttack?: number;
  kindledCharge?: number;
  witherTransfer?: number;
  wispDeathBlock?: number;
  stallDraw?: number;
  stallBlock?: number;
  foreseeDraw?: number;
  stalledVuln?: number;
  zenithEnergy?: number;
  bankCharge?: number;
  lowHpBlock?: number;
  startExposed?: number;
  everyThird?: number;
  startCharge?: number;
  /** Run level. */
  energy?: number;
  hearthHeal?: number;
  fightGold?: number;
  rewardCards?: number;
  afterFightLoseHp?: number;
  kindleHeal?: number;
  crowned?: number;
}

export interface Fighter {
  hp: number;
  maxHp: number;
  block: number;
  status: Partial<Record<StatusId, number>>;
}

/** A Wisp's HP equals its power: damage to a Wisp lowers its power. */
export interface Wisp {
  power: number;
  grow: number;
}

export interface EnemyState extends Fighter {
  uid: number;
  defId: string;
  /** Index into def.moves of the move it will make next (its intent). */
  intent: number;
  lastMove: number;
  stalled: boolean;
}

export interface CombatStats {
  turns: number;
  cardsPlayed: number;
  /** Sum over player turns of cards in hand at turn start. */
  handCardTurns: number;
  /** Sum over player turns of gated cards in hand at turn start. */
  gatedCardTurns: number;
  /** Player turns that started with at least one gated card in hand. */
  turnsWithGated: number;
  channels: number;
  chargeSpent: number;
  damageTaken: number;
  /** 'wheel': pips paid off-colour (2 crystals each) and crystals left unspent at end of turn. */
  offColorPips?: number;
  crystalsWasted?: number;
}

export type CombatPhase = 'player' | 'won' | 'lost';

/**
 * A choice the player must make before anything else happens. Holds the rest
 * of the interrupted card so resolution can continue afterwards.
 */
export interface Pending {
  type: 'foresee';
  cards: CardInstance[];
  rest: Effect[];
  target: number | undefined;
  card: CardInstance;
  cardDest: 'discard' | 'faded';
}

export interface CombatState {
  rng: number;
  turn: number;
  phase: CombatPhase;
  player: Fighter;
  wisps: Wisp[];
  /** Index of the Wisp the last summon created or grew (-1 if none). */
  lastWisp: number;
  energy: number;
  maxEnergy: number;
  /**
   * rules.mana 'wheel' only: crystals left this turn (energy mirrors the
   * count) and the deck's Hour weights that colour them. Absent = gate mode.
   */
  crystals?: ColorId[];
  wheel?: ColorMap;
  /** rules.wheelSplit 'major': [major, minor] Hours that fix the crystals. */
  wheelHours?: ColorId[];
  /** rules.wheelMinPip when the fight started. */
  minPip?: number;
  /** Major Hour whose gift (gifts.ts) is active this fight. */
  gift?: ColorId;
  /** Gift is the Crowned (boss keepsake) version. */
  crowned?: boolean;
  /** Keepsake numbers for this fight (absent = none). */
  mods?: KeepMods;
  /** Keepsake one-shots used this fight or turn. */
  used?: { firstAttack?: boolean; lowHp?: boolean; zenith?: boolean; bonus?: number };
  /** Keepsake ids held this fight. */
  keeps?: string[];
  attunement: ColorMap;
  charge: ColorMap;
  drawPile: CardInstance[]; // top of pile = end of array
  hand: CardInstance[];
  discardPile: CardInstance[];
  fadedPile: CardInstance[];
  enemies: EnemyState[];
  pending: Pending | null;
  cardsPlayedThisTurn: number;
  colorsPlayedThisTurn: ColorId[];
  channelsThisTurn: number;
  nextUid: number;
  stats: CombatStats;
  /** Human-readable event log; only filled when `logEnabled`. */
  logEnabled: boolean;
  log: string[];
}

export type CombatAction =
  | { type: 'play'; uid: number; target?: number; useCharge?: boolean }
  | { type: 'channel'; uid: number; mode: 'charge' | 'draw' }
  /** Resolve a pending Foresee: `discard` uids leave; `top` lists kept uids, first = drawn first. */
  | { type: 'foresee'; discard: number[]; top: number[] }
  | { type: 'endTurn' };
