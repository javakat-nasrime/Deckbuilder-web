/**
 * Kindled cards: every card has one upgraded version, id `${id}+`.
 *
 * Authoring rule (keeps upgrades readable at a glance): one kind of change per
 * card, and never a mechanic the card did not already have.
 *  - Numbers: the card's main numbers rise by about a third.
 *  - Cost: costs 1 less.
 *  - Drawback: Toll drops, or a Charge rider costs 1 less.
 * Pips and requirements never change, so Kindling never moves Attunement.
 */
import type { CardDef, ChargeRider, Effect } from '../engine/types.js';
import { aoe, blk, dmg, draw, energy, exposed, foresee, growLast, growWisps, heal, riposte, st, stall, streak, summon, ward, when, wither, charge as gainCharge, chorus } from './dsl.js';

interface Patch {
  cost?: number;
  effects?: Effect[];
  charge?: ChargeRider;
  toll?: number;
  fade?: boolean;
  text: string;
}

const rider = (color: string, cost: number, ...effects: Effect[]): ChargeRider => ({ color, cost, effects });
const D = 'dawn';
const N = 'noon';
const G = 'gloam';
const M = 'midnight';
const V = 'vigil';
const atk9 = { effects: [dmg(9)], text: 'Deal 9 damage.' };
const blk8 = { effects: [blk(8)], text: 'Gain 8 Block.' };

export const KINDLE: Record<string, Patch> = {
  // Basics
  dawn_glimmer: atk9,
  noon_sunstrike: atk9,
  gloam_embercut: atk9,
  midnight_moonblade: atk9,
  vigil_lanternswing: atk9,
  dawn_hearthglow: blk8,
  noon_parry: blk8,
  gloam_duskveil: blk8,
  midnight_nightcloak: blk8,
  vigil_steady: blk8,
  // Signatures
  sig_dawn_noon: { effects: [dmg(6), summon(2)], text: 'Deal 6 damage. Summon a 2-power Wisp.' },
  sig_dawn_gloam: { toll: 0, text: 'Summon a 4-power Wisp.' },
  sig_dawn_midnight: { effects: [summon(4)], text: 'Hold. Summon a 4-power Wisp.' },
  sig_dawn_vigil: { effects: [blk(7), summon(2)], text: 'Gain 7 Block. Summon a 2-power Wisp.' },
  sig_noon_gloam: { effects: [dmg(9)], text: 'Toll 1. Deal 9 damage.' },
  sig_noon_midnight: { effects: [dmg(8), foresee(3)], text: 'Deal 8 damage. Foresee 3.' },
  sig_noon_vigil: { effects: [dmg(6), riposte(4)], text: 'Deal 6 damage. Gain 4 Riposte.' },
  sig_gloam_midnight: { effects: [wither(5), foresee(2)], text: 'Apply 5 Wither. Foresee 2.' },
  sig_gloam_vigil: { effects: [blk(12)], text: 'Toll 1. Gain 12 Block.' },
  sig_midnight_vigil: { effects: [blk(9)], text: 'Hold. Gain 9 Block.' },
  // Dawn
  dawn_first_light: { charge: rider(D, 1, growLast(1)), text: 'Summon a 2-power Wisp. Dawn 1: It gains Grow 1.' },
  dawn_morning_chorus: { cost: 0, text: 'At the start of your turn, Wisps gain 1 power.' },
  dawn_warm_rays: { effects: [blk(8), when({ hasWisp: true }, heal(3))], text: 'Gain 8 Block. If you have a Wisp, heal 3 HP.' },
  dawn_sparrow_song: { effects: [summon(4)], charge: rider(D, 2, summon(3)), text: 'Summon a 4-power Wisp. Dawn 2: Summon a 3-power Wisp.' },
  dawn_tend: { effects: [growWisps(3), blk(5)], text: 'Wisps gain 3 power. Gain 5 Block. Dawn 2: Draw 1 card.' },
  dawn_dayspring: { effects: [dmg(8, { scale: { per: 'wisps', mult: 3 } })], text: 'Deal 8 damage, plus 3 per Wisp.' },
  dawn_seedling_ward: { effects: [blk(14), summon(2)], text: 'Gain 14 Block. Summon a 2-power Wisp.' },
  dawn_sunrise_choir: { effects: [summon(4), summon(4), summon(4)], text: 'Summon three 4-power Wisps. Fade.' },
  dawn_ancient_bloom: { cost: 0, text: 'At the start of your turn, Wisps gain 2 power.' },
  dawn_halo: { effects: [heal(12), blk(10)], text: 'Heal 12 HP. Gain 10 Block. Fade.' },
  // Noon
  noon_sunglint: { effects: [dmg(5), streak(3, draw(1))], text: 'Deal 5 damage. Streak 3: Draw 1 card.' },
  noon_zenith_cut: { effects: [dmg(5, { times: 2 })], charge: rider(N, 2, dmg(5)), text: 'Deal 5 damage twice. Noon 2: Deal 5 damage again.' },
  noon_flare: { effects: [dmg(7), exposed(3)], text: 'Deal 7 damage. Apply 3 Exposed.' },
  noon_quickstep: { effects: [blk(5), streak(3, draw(1))], text: 'Gain 5 Block. Streak 3: Draw 1 card.' },
  noon_blaze_edge: { effects: [dmg(9), streak(4, dmg(9))], text: 'Deal 9 damage. Streak 4: Deal 9 damage again.' },
  noon_glare: { effects: [aoe(9)], text: 'Deal 9 damage to all enemies. Noon 2: Apply 1 Exposed to all enemies.' },
  noon_high_sun: { effects: [dmg(18), streak(3, energy(1))], text: 'Deal 18 damage. Streak 3: Gain 1 Energy.' },
  noon_hundred_flashes: { effects: [dmg(0, { target: 'allFoes', scale: { per: 'cardsPlayed', mult: 4 } })], text: 'Deal 4 damage to all enemies per card played this turn.' },
  noon_solar_flurry: { effects: [dmg(3, { times: 5 })], text: 'Deal 3 damage 5 times.' },
  noon_fervor: { effects: [st('strength', 3)], text: 'Gain 3 Strength.' },
  // Gloam
  gloam_ashen_bargain: { toll: 1, text: 'Toll 1. Draw 2 cards. Gain 1 Energy.' },
  gloam_lengthening_shadow: { effects: [dmg(7), wither(4)], charge: rider(G, 2, wither(4)), text: 'Deal 7 damage. Apply 4 Wither. Gloam 2: Apply 4 more Wither.' },
  gloam_last_light: { effects: [dmg(16)], text: 'Deal 16 damage. Fade.' },
  gloam_smolder: { effects: [wither(7)], text: 'Apply 7 Wither.' },
  gloam_blood_lantern: { effects: [dmg(18)], text: 'Toll 2. Deal 18 damage.' },
  gloam_dimming: { effects: [wither(3, 'allFoes'), blk(6)], text: 'Apply 3 Wither to all enemies. Gain 6 Block.' },
  gloam_sunset_pact: { effects: [aoe(10)], text: 'Toll 2. Deal 10 damage to all enemies. Gloam 2: Apply 2 Wither to all enemies.' },
  gloam_siphon_dusk: { effects: [dmg(9), heal(4)], text: 'Deal 9 damage. Heal 4 HP.' },
  gloam_final_ember: { effects: [dmg(4, { scale: { per: 'targetWither', mult: 4 } })], text: 'Deal 4 damage, plus 4 per Wither on the target.' },
  gloam_hourglass: { toll: 2, text: 'Toll 2. Gain 2 Energy. Draw 3 cards. Fade.' },
  gloam_long_dusk: { cost: 1, text: 'Apply 10 Wither. Fade.' },
  // Midnight
  midnight_starchart: { effects: [foresee(4), draw(2)], text: 'Foresee 4. Draw 2 cards.' },
  midnight_moonward: { effects: [blk(10)], text: 'Hold. Gain 10 Block.' },
  midnight_hush: { cost: 0, text: 'Stall an enemy. Fade.' },
  midnight_dream_thread: { effects: [draw(3)], text: 'Hold. Draw 3 cards.' },
  midnight_crescent: { effects: [dmg(10), foresee(2)], text: 'Deal 10 damage. Foresee 2.' },
  midnight_night_watch: { effects: [blk(16)], text: 'Gain 16 Block. Midnight 2: Draw 2 cards.' },
  midnight_lunar_tide: { charge: rider(M, 2, dmg(10)), text: 'Deal 6 damage. Midnight 2: Deal 10 more damage.' },
  midnight_stopped_clock: { cost: 0, text: 'Stall all enemies. Fade.' },
  midnight_prophecy: { effects: [foresee(5), draw(3), energy(1)], text: 'Foresee 5. Draw 3 cards. Gain 1 Energy.' },
  midnight_moonfall: { effects: [dmg(15)], charge: rider(M, 4, dmg(15)), text: 'Hold. Deal 15 damage. Midnight 4: Deal 15 damage again.' },
  // Vigil
  vigil_lantern_guard: { effects: [blk(9), ward()], text: 'Gain 9 Block. Gain Ward.' },
  vigil_watchmans_answer: { effects: [blk(6), riposte(3)], charge: rider(V, 2, riposte(4)), text: 'Gain 6 Block. Gain 3 Riposte. Vigil 2: Gain 4 more Riposte.' },
  vigil_bulwark_slam: { cost: 0, text: 'Deal damage equal to your Block.' },
  vigil_hold_the_gate: { effects: [blk(19), ward()], text: 'Gain 19 Block. Gain Ward.' },
  vigil_counterguard: { effects: [blk(7), riposte(3)], text: 'Gain 7 Block. Gain 3 Riposte.' },
  vigil_lamplight_bash: { effects: [dmg(7), blk(5)], text: 'Deal 7 damage. Gain 5 Block.' },
  vigil_stance: { charge: rider(V, 2, blk(6)), effects: [blk(7), ward()], text: 'Gain 7 Block. Gain Ward. Vigil 2: Gain 6 more Block.' },
  vigil_long_watch: { effects: [blk(20), ward()], text: 'Gain 20 Block. Gain Ward.' },
  vigil_thousand_answers: { effects: [riposte(9)], text: 'Gain 9 Riposte.' },
  vigil_dawnbreak: { effects: [dmg(0, { scale: { per: 'block', mult: 1.5 } })], text: 'Deal damage equal to 1.5× your Block.' },
  // Gold
  gold_dawn_noon: { effects: [dmg(5), summon(3), streak(4, dmg(0, { target: 'front', scale: { per: 'wispPower', mult: 1 } }))], text: 'Deal 5 damage. Summon a 3-power Wisp. Streak 4: Wisps strike now.' },
  gold_dawn_gloam: { toll: 1, text: 'Toll 1. Wisps gain 3 power. Apply 4 Wither.' },
  gold_dawn_midnight: { effects: [summon(3, 1)], text: 'Hold. Summon a 3-power Wisp with Grow 1.' },
  gold_dawn_vigil: { effects: [blk(11), ward(), summon(3)], text: 'Gain 11 Block. Gain Ward. Summon a 3-power Wisp.' },
  gold_noon_gloam: { effects: [dmg(6, { times: 3 })], text: 'Toll 3. Deal 6 damage 3 times.' },
  gold_noon_midnight: { effects: [stall(), dmg(9)], text: 'Stall an enemy. Deal 9 damage.' },
  gold_noon_vigil: { effects: [blk(6), riposte(4), streak(3, riposte(4))], text: 'Gain 6 Block. Gain 4 Riposte. Streak 3: Gain 4 more Riposte.' },
  gold_gloam_midnight: { effects: [wither(6), foresee(3)], text: 'Apply 6 Wither. Foresee 3.' },
  gold_gloam_vigil: { effects: [blk(18), ward()], text: "Toll 2. Gain 18 Block. Gain Ward." },
  gold_midnight_vigil: { cost: 1, text: 'Gain 6 Block. Stall an enemy.' },
  // Colorless
  prism_lantern: { effects: [blk(8), chorus(2, draw(1)), chorus(3, energy(1))], text: 'Gain 8 Block. Chorus 2: Draw 1 card. Chorus 3: Gain 1 Energy.' },
  prism_five_hour_strike: { effects: [dmg(8), chorus(3, dmg(12))], text: 'Deal 8 damage. Chorus 3: Deal 12 more damage.' },
  prism_full_day: { effects: [aoe(10), chorus(3, aoe(10))], text: 'Deal 10 damage to all enemies. Chorus 3: Deal 10 more damage to all enemies.' },
  prism_borrowed_light: { fade: false, effects: [gainCharge(D, 1), gainCharge(N, 1), gainCharge(G, 1), gainCharge(M, 1), gainCharge(V, 1)], text: 'Gain 1 Charge of every color.' },
};

/** Build `${id}+` for every card with a patch. */
export function buildKindled(cards: Record<string, CardDef>): Record<string, CardDef> {
  const out: Record<string, CardDef> = {};
  for (const [id, p] of Object.entries(KINDLE)) {
    const c = cards[id];
    if (!c) throw new Error(`kindle: unknown card ${id}`);
    const k: CardDef = { ...c, id: `${id}+`, name: `${c.name}+`, kindled: true, base: id, text: p.text, rating: c.rating + 1 };
    if (p.cost !== undefined) k.cost = p.cost;
    if (p.effects) k.effects = p.effects;
    if (p.charge) k.charge = p.charge;
    if (p.toll !== undefined) k.toll = p.toll || undefined;
    if (p.fade !== undefined) k.fade = p.fade || undefined;
    out[k.id] = k;
  }
  return out;
}
