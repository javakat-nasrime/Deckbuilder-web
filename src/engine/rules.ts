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
 * Tunable rules. Everything the simulator wants to compare lives here rather
 * than being hard-coded, so a variant is one object away.
 */
export interface Rules {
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
}

/**
 * Live rules. Color rules are rec3 from the color lab (picked by MFR
 * 2026-12-19): Hour slots, each Hour starts at 2 Attunement, rare pity, third
 * Hour only from the shop's Attune service. See src/sim/colorRuleSets.ts.
 */
export const DEFAULT_RULES: Rules = {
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
};

export interface Ctx {
  content: Content;
  rules: Rules;
}
