/**
 * Keepsakes (the game's relics): passive items a run collects.
 *
 * Design rules (see the "Relics, rarity and upgrades" walkthrough):
 *  - Most keepsakes hook a mechanic this game owns (Charge, Wisps, Streak,
 *    Toll, Wither, Foresee, Stall, Ward, Riposte, Chorus, Kindle, Hearths), so
 *    they are original and push synergy rather than raw stats.
 *  - A keepsake tied to an Hour is only offered to runs with that Hour, so an
 *    offer is never dead.
 *  - Boss keepsakes change a rule and carry a cost.
 *  - The run's starting keepsake is its lead Hour's gift (gifts.ts).
 *
 * Effects resolve as the player's. Numbers live in `mods` and are summed.
 */
import type { ColorId, Effect, KeepMods } from './types.js';

export type KeepRarity = 'common' | 'uncommon' | 'rare' | 'boss';

export interface KeepsakeDef {
  id: string;
  name: string;
  text: string;
  rarity: KeepRarity;
  /** Offered only when this Hour is one of the run's Hours. */
  hour?: ColorId;
  /** Offered only under this mana model. */
  mana?: 'gate' | 'wheel';
  /** Once, after the first draw of each fight. */
  fight?: Effect[];
  /** Start of each of your turns. */
  turn?: Effect[];
  /** Start of each turn with no Wisp. */
  turnNoWisp?: Effect[];
  /** On pickup. */
  take?: { kindle?: number; maxHp?: number };
  mods?: KeepMods;
  /** Rough value for the simulator's bot (0-10). Not shown to players. */
  botValue: number;
  /** Short note on why it exists, for design review. */
  why: string;
}

const block = (amount: number): Effect => ({ type: 'block', amount });

export const KEEPSAKES: KeepsakeDef[] = [
  // ---------------------------------------------------------------- common
  { id: 'tinder_pouch', name: 'Tinder Pouch', rarity: 'common', text: 'Start each fight with 1 Charge of each of your Hours.', mods: { startCharge: 1 }, botValue: 5, why: 'Turn-1 riders for any deck.' },
  { id: 'hearth_brick', name: 'Hearth Brick', rarity: 'common', text: 'Hearths heal 15 more HP.', mods: { hearthHeal: 15 }, botValue: 3, why: 'Makes Kindle-or-rest easier.' },
  { id: 'wick_bundle', name: 'Bundle of Wicks', rarity: 'common', text: 'When taken, Kindle 2 random cards.', take: { kindle: 2 }, botValue: 5, why: 'Upgrades without a Hearth.' },
  { id: 'lamp_pole', name: "Lamplighter's Pole", rarity: 'common', text: 'Your first attack each fight deals 8 more damage.', mods: { firstAttack: 8 }, botValue: 4, why: 'Small, flat opener.' },
  { id: 'waxed_coat', name: 'Waxed Coat', rarity: 'common', text: 'Start each fight with 5 Block.', fight: [block(5)], botValue: 4, why: 'Flat turn-1 safety. (With Ward it was the strongest keepsake in the audit.)' },
  { id: 'tin_cup', name: 'Tin Cup', rarity: 'common', text: 'Fights give 8 more gold.', mods: { fightGold: 8 }, botValue: 3, why: 'Economy pick.' },
  // -------------------------------------------------------------- uncommon
  { id: 'iron_kettle', name: 'Iron Kettle', rarity: 'uncommon', text: 'When you Kindle at a Hearth, also heal 10 HP.', mods: { kindleHeal: 10 }, botValue: 4, why: 'Softens the Hearth choice.' },
  { id: 'oil_flask', name: 'Oil Flask', rarity: 'uncommon', text: 'The first time each fight you drop below half HP, gain 12 Block.', mods: { lowHpBlock: 12 }, botValue: 4, why: 'Safety net.' },
  { id: 'sun_compass', name: 'Sun Compass', rarity: 'uncommon', text: 'Card rewards show 1 more card.', mods: { rewardCards: 1 }, botValue: 5, why: 'More choice, not more power.' },
  { id: 'ember_heart', name: 'Ember Heart', rarity: 'uncommon', text: 'Kindled cards give 1 more Charge when played.', mods: { kindledCharge: 1 }, botValue: 4, why: 'Ties Kindle to Charge riders.' },
  // ------------------------------------------------------------------ rare
  { id: 'prism_shard', name: 'Prism Shard', rarity: 'rare', text: 'Chorus counts 1 more Hour.', mods: { chorusBonus: 1 }, botValue: 4, why: 'Opens Chorus to two-Hour decks.' },
  { id: 'clockwork_lark', name: 'Clockwork Lark', rarity: 'rare', text: 'Every third turn, gain 1 Energy and draw 1 card.', mods: { everyThird: 1 }, botValue: 7, why: 'A big turn you can plan for.' },
  // ------------------------------------------------------------------ Dawn
  { id: 'nest_lamp', name: 'Nest Lamp', rarity: 'uncommon', hour: 'dawn', text: 'Wisps you summon have 1 more power.', mods: { summonBonus: 1 }, botValue: 6, why: 'Wisp decks.' },
  { id: 'seed_pouch', name: 'Seed Pouch', rarity: 'uncommon', hour: 'dawn', text: 'When a Wisp dies, gain 4 Block.', mods: { wispDeathBlock: 4 }, botValue: 4, why: 'Answers area attacks that kill Wisps.' },
  { id: 'robin_feather', name: 'Robin Feather', rarity: 'rare', hour: 'dawn', text: 'Start of turn: if you have no Wisp, summon a 1-power Wisp.', turnNoWisp: [{ type: 'summon', power: 1 }], botValue: 7, why: 'Wisp decks never start empty.' },
  // ------------------------------------------------------------------ Noon
  { id: 'glass_bell', name: 'Glass Bell', rarity: 'uncommon', hour: 'noon', text: 'Your first card each turn counts as 2 cards played.', mods: { streakHead: 1 }, botValue: 6, why: 'Streak comes one card sooner.' },
  { id: 'burning_glass', name: 'Burning Glass', rarity: 'uncommon', hour: 'noon', text: 'When you apply Exposed, apply 1 more.', mods: { exposedBonus: 1 }, botValue: 5, why: 'Exposed decks.' },
  { id: 'zenith_mirror', name: 'Zenith Mirror', rarity: 'rare', hour: 'noon', text: 'Streak 4: Gain 1 Energy. Once per turn.', mods: { zenithEnergy: 1 }, botValue: 6, why: 'Rewards long chains.' },
  // ----------------------------------------------------------------- Gloam
  { id: 'tithe_bowl', name: 'Tithe Bowl', rarity: 'uncommon', hour: 'gloam', text: 'Toll costs 1 less HP.', mods: { tollReduce: 1 }, botValue: 5, why: 'Toll decks.' },
  { id: 'nightshade', name: 'Nightshade Vial', rarity: 'uncommon', hour: 'gloam', text: 'When you apply Wither, apply 1 more.', mods: { witherBonus: 1 }, botValue: 6, why: 'Wither decks.' },
  { id: 'last_ember', name: 'Last Ember', rarity: 'rare', hour: 'gloam', text: 'When an enemy with Wither dies, its Wither moves to another enemy.', mods: { witherTransfer: 1 }, botValue: 5, why: 'Wither carries through group fights.' },
  // -------------------------------------------------------------- Midnight
  { id: 'star_lens', name: 'Star Lens', rarity: 'uncommon', hour: 'midnight', text: 'After you Foresee, draw 1 card.', mods: { foreseeDraw: 1 }, botValue: 4, why: 'Foresee decks.' },
  { id: 'owl_quill', name: 'Owl Quill', rarity: 'uncommon', hour: 'midnight', text: 'When you Stall an enemy, draw 1 card and gain 4 Block.', mods: { stallDraw: 1, stallBlock: 4 }, botValue: 5, why: 'Stall decks.' },
  { id: 'moon_almanac', name: 'Moon Almanac', rarity: 'rare', hour: 'midnight', text: 'Stalled enemies take 50% more damage.', mods: { stalledVuln: 1 }, botValue: 6, why: 'Turns a Stall into a damage window.' },
  // ----------------------------------------------------------------- Vigil
  { id: 'gate_nail', name: 'Gate Nail', rarity: 'uncommon', hour: 'vigil', text: 'When you gain Ward, gain 4 Block.', mods: { wardBlock: 4 }, botValue: 5, why: 'Ward decks.' },
  { id: 'briar_gauntlet', name: 'Briar Gauntlet', rarity: 'uncommon', hour: 'vigil', text: 'Start of turn: gain 1 Riposte.', turn: [{ type: 'status', status: 'riposte', stacks: 1 }], botValue: 5, why: 'Riposte decks.' },
  { id: 'mirror_shield', name: 'Mirror Shield', rarity: 'rare', hour: 'vigil', text: 'Riposte damage also gives you that much Block.', mods: { riposteBlock: 1 }, botValue: 6, why: 'Riposte becomes defense too.' },
  // ------------------------------------------------------------------ boss
  { id: 'second_wick', name: 'Second Wick', rarity: 'boss', text: '+1 Energy each turn. Lose 4 HP after each fight.', mods: { energy: 1, afterFightLoseHp: 4 }, botValue: 9, why: 'Power for attrition.' },
  { id: 'heavy_lantern', name: 'Heavy Lantern', rarity: 'boss', text: '+1 Energy each turn. Start each fight with 2 Exposed.', mods: { energy: 1, startExposed: 2 }, botValue: 8, why: 'Power for a weak opening.' },
  { id: 'banked_coals', name: 'Banked Coals', rarity: 'boss', text: 'Charge carries over between turns (up to 6). Leftover Charge no longer turns into damage or Block.', mods: { bankCharge: 1 }, botValue: 6, why: 'Rewrites Charge timing.' },
  { id: 'crowned_hour', name: 'Crowned Hour', rarity: 'boss', text: 'Your gift grows stronger.', mods: { crowned: 1 }, botValue: 7, why: 'Doubles down on the lead Hour.' },
  { id: 'third_light', name: 'Third Light', rarity: 'boss', mana: 'gate', text: 'Add a third Hour to your run.', botValue: 5, why: 'A free third Hour (normally bought at a Peddler).' },
];

export const KEEPSAKE_BY_ID: Record<string, KeepsakeDef> = Object.fromEntries(KEEPSAKES.map((k) => [k.id, k]));

/** `third_light:dawn` style ids carry a parameter. */
export function keepsakeDef(id: string): KeepsakeDef {
  const base = id.split(':')[0] as string;
  const k = KEEPSAKE_BY_ID[base];
  if (!k) throw new Error(`unknown keepsake ${id}`);
  return k;
}

export function keepParam(id: string): string | undefined {
  return id.split(':')[1];
}

/** Sum of mods over held keepsakes. */
export function sumMods(ids: readonly string[]): KeepMods {
  const out: KeepMods = {};
  for (const id of ids) {
    const m = keepsakeDef(id).mods;
    if (!m) continue;
    for (const [k, v] of Object.entries(m) as [keyof KeepMods, number][]) out[k] = (out[k] ?? 0) + v;
  }
  return out;
}
