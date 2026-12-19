import type { Content } from './content.js';

/** Which formula turns the deck into per-color Attunement. */
export type AttunementFormula =
  /** Sum of pips printed on cards (basic 0, common 1, rare 2). Working design. */
  | 'weighted'
  /**
   * Number of cards of the color, basics included, minus the starting deck's
   * count so every formula starts at 0. Removing any card of the color costs 1.
   */
  | 'raw'
  /** Weighted pips as a share of the deck, scaled; small decks are padded. */
  | 'share'
  /** Weighted pips, but a color's Attunement never drops when cards leave. */
  | 'highwater';

/**
 * Relics (keepsakes), a third rarity and card upgrades (Kindle). Live since
 * MFR picked "Build all three" (2026-12-19).
 */
export interface ProgressionRules {
  /** Uncommon becomes its own reward tier with these odds (rest after rare = common). */
  rarity3: boolean;
  uncommonChance: { fight: number; elite: number; boss: number; shop: number };
  /** Hearths offer Rest or Kindle a card. */
  kindle: boolean;
  /** Chance per offered card to arrive already Kindled, by act. */
  actKindleChance: [number, number, number];
  /** Dread card rewards: one of the cards arrives Kindled. */
  eliteKindledCard: boolean;
  keepsakes: boolean;
  /** Keepsakes to choose from after a Dread (pick 1). */
  eliteKeepsakeChoices: number;
  /** Boss keepsakes to choose from after acts 1 and 2 (pick 1). */
  bossKeepsakeChoices: number;
  /** Caches hold a common or uncommon keepsake instead of gold. */
  cacheKeepsake: boolean;
  /** Peddlers sell one keepsake. */
  shopKeepsake: boolean;
  /** The lead Hour's gift is the starting keepsake under any mana model. */
  startGift: boolean;
  /** Keepsake rarity weights for Dread offers [common, uncommon, rare]. */
  eliteKeepWeights: [number, number, number];
  keepPrice: { common: number; uncommon: number; rare: number };
  /** Enemy HP multipliers that pay for the extra player power. */
  enemyHp: { fight: number; elite: number; boss: number };
}

export const PROGRESSION: ProgressionRules = {
  rarity3: true,
  uncommonChance: { fight: 0.37, elite: 0.5, boss: 0, shop: 0.4 },
  kindle: true,
  actKindleChance: [0, 0.12, 0.25],
  eliteKindledCard: true,
  keepsakes: true,
  eliteKeepsakeChoices: 2,
  bossKeepsakeChoices: 3,
  cacheKeepsake: true,
  shopKeepsake: true,
  startGift: true,
  eliteKeepWeights: [0.5, 0.35, 0.15],
  keepPrice: { common: 150, uncommon: 190, rare: 250 },
  // Tuned so the sim bot wins about as often as before these systems (52% -> 55%).
  enemyHp: { fight: 1.25, elite: 1.6, boss: 1.9 },
};

/**
 * Tunable rules. Everything the simulator wants to compare lives here rather
 * than being hard-coded, so a variant is one object away.
 */
export interface Rules {
  /**
   * How cards are paid for.
   * - 'gate' (live): Energy pays, Attunement gates.
   * - 'wheel' (prototype): coloured crystals pay, no gate (see crystals.ts).
   */
  mana: 'gate' | 'wheel';
  /** 'wheel': crystals each turn that pay any pip (the rest follow the deck's Hours). */
  wheelWild: number;
  /**
   * 'wheel': how crystals get their Hours.
   * - 'deck': follow the deck's Hour share (odd crystals alternate).
   * - 'major': fixed by the run's major and minor Hour. Order of slots is
   *   major, major, minor, minor, major, ... so 3 = 2+1, 4 = 2+2, 5 = 3+2.
   */
  wheelSplit: 'deck' | 'major';
  /** 'wheel': least pips a coloured card pays in its Hour. 1 = every coloured card; 0 = printed pips only (basics pay none). */
  wheelMinPip: number;
  /** 'wheel' + 'major': the major Hour grants its gift (gifts.ts) in every fight. */
  majorGift: boolean;
  attunement: AttunementFormula;
  /** `share`: Attunement = round(shareScale * colorPips / max(deck, shareMinDeck)). */
  shareScale: number;
  shareMinDeck: number;
  /**
   * Reward filtering: a card is offered only if, after adding it, its total
   * Attunement shortfall is at most this. 0 = every offer is playable when taken.
   * Infinity disables filtering.
   */
  rewardSlack: number;
  /** Shop slots from your Hours may be this much Attunement short. */
  shopSlack: number;
  /** Attunement in a non-starting Hour that adds it to the reward Hours. */
  extraHourPips: number;
  /**
   * How a card reward screen is filled.
   * - 'hours': any card from the run's Hours (before 2026-12-19).
   * - 'slots' (default): one card per run Hour plus a flex slot (a playable gold card of
   *   the run's Hours, else a third Hour, Chorus card or either Hour). With a
   *   single run Hour (rules.startMode 'lead'), the other two slots show two
   *   different other Hours so a partner can emerge.
   */
  offerMode: 'hours' | 'slots';
  /** 'slots': chance the flex slot shows a playable gold card when one exists. */
  slotGoldChance: number;
  /**
   * Attunement each run Hour has before counting cards. Not printed on cards,
   * so removing cards never lowers it.
   */
  baseAttunement: number;
  /**
   * How a third Hour joins the run.
   * - 'shopWild' (before 2026-12-19): the shop's off-Hour slot; any Hour that reaches
   *   `extraHourPips` Attunement joins the reward Hours.
   * - 'paid' (default): only the shop's Attune service (`attunePrice`, +`attuneStep` per
   *   use). Shops then show no off-Hour card.
   * - 'none': no third Hour.
   */
  thirdHour: 'shopWild' | 'paid' | 'none';
  attunePrice: number;
  attuneStep: number;
  /**
   * Slay the Spire style rare offset: starts at `start`, rises by `step` each
   * time a common is rolled on a card reward, resets on a rare, capped at `cap`.
   * Added to ECONOMY.rareChance. null = off.
   */
  rarePity: { start: number; step: number; cap: number } | null;
  /**
   * 'pair' (default): the player picks two Hours. 'lead': the player picks one
   * Hour; the first other Hour to reach `extraHourPips` becomes the partner.
   */
  startMode: 'pair' | 'lead';
  /**
   * true (default): an offer may count its own pips toward its requirement, so a
   * card can read "needs 5" at Attunement 3 and still be playable once taken.
   * false: offers must be playable at the Attunement shown on the screen.
   */
  offerCountsOwnPips: boolean;
  /** How many gated cards may be Channeled per turn. 0 disables Channel. */
  channelPerTurn: number;
  /** Charge gained per card played, per color of the card. */
  chargePerPlay: number;
  chargeCap: number;
  /** Noon/Vigil end-of-turn quirks convert 1 per this many leftover Charge. */
  quirkChargeDivisor: number;
  /** Cap for colors with the chargePersists quirk. */
  persistentChargeCap: number;
  /** If true, a card's own Charge is added before its rider is paid. */
  chargeSelfFunds: boolean;
  /** Charge gained when Channeling for Charge. */
  channelCharge: number;
  handSize: number;
  baseEnergy: number;
  playerMaxHp: number;
  maxHandSize: number;
  /** Relics (keepsakes), the Uncommon tier and Kindle. null = off (before 2026-12-19). */
  progression: ProgressionRules | null;
}

/**
 * Live rules. Color rules are rec3 from the color lab (picked by MFR
 * 2026-12-19): Hour slots, each Hour starts at 2 Attunement, rare pity, third
 * Hour only from the shop's Attune service. See src/sim/colorRuleSets.ts.
 */
export const DEFAULT_RULES: Rules = {
  mana: 'gate',
  wheelWild: 0,
  wheelSplit: 'deck',
  wheelMinPip: 1,
  majorGift: false,
  attunement: 'weighted',
  shareScale: 25,
  shareMinDeck: 20,
  rewardSlack: 0,
  shopSlack: 1,
  extraHourPips: 2,
  offerMode: 'slots',
  slotGoldChance: 0,
  baseAttunement: 2,
  thirdHour: 'paid',
  attunePrice: 90,
  attuneStep: 40,
  rarePity: { start: -0.05, step: 0.01, cap: 0.4 },
  startMode: 'pair',
  offerCountsOwnPips: true,
  channelPerTurn: 1,
  chargePerPlay: 1,
  chargeCap: 10,
  quirkChargeDivisor: 2,
  persistentChargeCap: 6,
  chargeSelfFunds: false,
  channelCharge: 1,
  handSize: 5,
  baseEnergy: 3,
  playerMaxHp: 80,
  maxHandSize: 10,
  progression: PROGRESSION,
};

/**
 * Prototype: crystal mana (see crystals.ts). Major Hour 2 crystals, minor 1
 * (4 = 2+2, 5 = 3+2); basics pay no pip; rewards 2 major + 1 minor; no
 * Attunement filter. Rare pity and paid third Hour as in the colour lab's rec3.
 */
export const CRYSTAL_RULES: Rules = {
  ...DEFAULT_RULES,
  mana: 'wheel',
  wheelWild: 0,
  wheelSplit: 'major',
  wheelMinPip: 0,
  majorGift: true,
  offerMode: 'slots',
  slotGoldChance: 0,
  rewardSlack: Infinity,
  baseAttunement: 2,
  rarePity: { start: -0.05, step: 0.01, cap: 0.4 },
  thirdHour: 'paid',
};
/** The first crystal prototype: crystals follow the deck's Hours, one wild. */
export const CRYSTAL_DECK_RULES: Rules = { ...DEFAULT_RULES, mana: 'wheel', wheelWild: 1 };

export interface Ctx {
  content: Content;
  rules: Rules;
}
