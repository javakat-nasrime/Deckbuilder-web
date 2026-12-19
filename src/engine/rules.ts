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

export const DEFAULT_RULES: Rules = {
  attunement: 'weighted',
  shareScale: 25,
  shareMinDeck: 20,
  rewardSlack: 0,
  shopSlack: 1,
  extraHourPips: 2,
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
