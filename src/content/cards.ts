/**
 * First-pass card pool for the five Hours.
 *
 * Costing anchors (from the color spec): 1 Energy ~ 6 damage or 5 Block; a
 * Charge rider returns 2-3 value per Charge; 2 HP ~ 1 Gloam Charge.
 *
 * Attunement: basics print 0 pips, commons and uncommons 1, rares 2 (gold cards 1 per color).
 * Uncommons only differ from commons in reward odds (rules.progression.rarity3).
 * A card always counts toward its own requirement, so a common with
 * requirement 1 is playable the moment it is drafted. Requirements above a
 * card's own pips are what make it a commitment.
 *
 * Numbers are placeholders for the simulator to tune.
 */
import type { CardDef, CardType, ChargeRider, ColorMap, Effect, Rarity } from '../engine/types.js';
import {
  aoe,
  blk,
  chorus,
  dmg,
  draw,
  energy,
  exposed,
  foresee,
  growLast,
  growWisps,
  heal,
  riposte,
  st,
  stall,
  streak,
  summon,
  ward,
  when,
  wither,
  charge as gainCharge,
} from './dsl.js';

interface Spec {
  id: string;
  name: string;
  colors: string[];
  rarity: Rarity;
  type: CardType;
  cost: number;
  req?: ColorMap;
  pips?: ColorMap;
  effects: Effect[];
  charge?: ChargeRider;
  toll?: number;
  fade?: boolean;
  hold?: boolean;
  text: string;
  rating: number;
}

const card = (s: Spec): CardDef => ({ req: {}, ...s });
const rider = (color: string, cost: number, ...effects: Effect[]): ChargeRider => ({ color, cost, effects });

const DAWN = 'dawn';
const NOON = 'noon';
const GLOAM = 'gloam';
const MID = 'midnight';
const VIGIL = 'vigil';

// ---------------------------------------------------------------------------
// Basics: one attack and one Block per color. Attunement 0, colored, so they
// generate Charge from turn 1.
// ---------------------------------------------------------------------------
const basics: CardDef[] = [
  card({ id: 'dawn_glimmer', name: 'Glimmer', colors: [DAWN], rarity: 'basic', type: 'attack', cost: 1, effects: [dmg(6)], text: 'Deal 6 damage.', rating: 2 }),
  card({ id: 'dawn_hearthglow', name: 'Hearthglow', colors: [DAWN], rarity: 'basic', type: 'skill', cost: 1, effects: [blk(5)], text: 'Gain 5 Block.', rating: 2 }),
  card({ id: 'noon_sunstrike', name: 'Sunstrike', colors: [NOON], rarity: 'basic', type: 'attack', cost: 1, effects: [dmg(6)], text: 'Deal 6 damage.', rating: 2 }),
  card({ id: 'noon_parry', name: 'Parry', colors: [NOON], rarity: 'basic', type: 'skill', cost: 1, effects: [blk(5)], text: 'Gain 5 Block.', rating: 2 }),
  card({ id: 'gloam_embercut', name: 'Ember Cut', colors: [GLOAM], rarity: 'basic', type: 'attack', cost: 1, effects: [dmg(6)], text: 'Deal 6 damage.', rating: 2 }),
  card({ id: 'gloam_duskveil', name: 'Dusk Veil', colors: [GLOAM], rarity: 'basic', type: 'skill', cost: 1, effects: [blk(5)], text: 'Gain 5 Block.', rating: 2 }),
  card({ id: 'midnight_moonblade', name: 'Moonblade', colors: [MID], rarity: 'basic', type: 'attack', cost: 1, effects: [dmg(6)], text: 'Deal 6 damage.', rating: 2 }),
  card({ id: 'midnight_nightcloak', name: 'Nightcloak', colors: [MID], rarity: 'basic', type: 'skill', cost: 1, effects: [blk(5)], text: 'Gain 5 Block.', rating: 2 }),
  card({ id: 'vigil_lanternswing', name: 'Lantern Swing', colors: [VIGIL], rarity: 'basic', type: 'attack', cost: 1, effects: [dmg(6)], text: 'Deal 6 damage.', rating: 2 }),
  card({ id: 'vigil_steady', name: 'Steady', colors: [VIGIL], rarity: 'basic', type: 'skill', cost: 1, effects: [blk(5)], text: 'Gain 5 Block.', rating: 2 }),
];

// ---------------------------------------------------------------------------
// Signature cards: one per pair, in that pair's starting deck. Attunement 0.
// ---------------------------------------------------------------------------
const sig = (id: string, name: string, colors: [string, string], type: CardType, cost: number, effects: Effect[], text: string, extra: Partial<Spec> = {}) =>
  card({ id: `sig_${id}`, name, colors, rarity: 'basic', type, cost, effects, text, rating: 4, ...extra });

const signatures: CardDef[] = [
  sig('dawn_noon', 'Morning Bell', [DAWN, NOON], 'attack', 1, [dmg(4), summon(1)], 'Deal 4 damage. Summon a 1-power Wisp.'),
  sig('dawn_gloam', 'Grave Bloom', [DAWN, GLOAM], 'skill', 1, [summon(4)], 'Toll 1. Summon a 4-power Wisp.', { toll: 1 }),
  sig('dawn_midnight', 'Moonseed', [DAWN, MID], 'skill', 1, [summon(3)], 'Hold. Summon a 3-power Wisp.', { hold: true }),
  sig('dawn_vigil', 'Nestguard', [DAWN, VIGIL], 'skill', 1, [blk(5), summon(1)], 'Gain 5 Block. Summon a 1-power Wisp.'),
  sig('noon_gloam', 'Flashburn', [NOON, GLOAM], 'attack', 0, [dmg(6)], 'Toll 1. Deal 6 damage.', { toll: 1 }),
  sig('noon_midnight', 'Meridian', [NOON, MID], 'attack', 1, [dmg(6), foresee(2)], 'Deal 6 damage. Foresee 2.'),
  sig('noon_vigil', 'Riposte Stance', [NOON, VIGIL], 'attack', 1, [dmg(5), riposte(2)], 'Deal 5 damage. Gain 2 Riposte.'),
  sig('gloam_midnight', 'Ill Omen', [GLOAM, MID], 'skill', 1, [wither(3), foresee(1)], 'Apply 3 Wither. Foresee 1.'),
  sig('gloam_vigil', 'Bloodward', [GLOAM, VIGIL], 'skill', 1, [blk(9)], 'Toll 1. Gain 9 Block.', { toll: 1 }),
  sig('midnight_vigil', 'Patient Watch', [MID, VIGIL], 'skill', 1, [blk(6)], 'Hold. Gain 6 Block.', { hold: true }),
];

// ---------------------------------------------------------------------------
// Dawn: companions and growth.
// ---------------------------------------------------------------------------
const dawn: CardDef[] = [
  card({ id: 'dawn_first_light', name: 'First Light', colors: [DAWN], rarity: 'common', type: 'skill', cost: 1, req: { dawn: 1 }, effects: [summon(2)], charge: rider(DAWN, 2, growLast(1)), text: 'Summon a 2-power Wisp. Dawn 2: It gains Grow 1.', rating: 7 }),
  card({ id: 'dawn_morning_chorus', name: 'Morning Chorus', colors: [DAWN], rarity: 'uncommon', type: 'power', cost: 1, req: { dawn: 2 }, effects: [st('wispGrowth', 1)], text: 'At the start of your turn, Wisps gain 1 power.', rating: 7 }),
  card({ id: 'dawn_warm_rays', name: 'Warm Rays', colors: [DAWN], rarity: 'common', type: 'skill', cost: 1, req: { dawn: 1 }, effects: [blk(6), when({ hasWisp: true }, heal(2))], text: 'Gain 6 Block. If you have a Wisp, heal 2 HP.', rating: 5 }),
  card({ id: 'dawn_sparrow_song', name: 'Sparrow Song', colors: [DAWN], rarity: 'uncommon', type: 'skill', cost: 1, req: { dawn: 2 }, effects: [summon(3)], charge: rider(DAWN, 2, summon(2)), text: 'Summon a 3-power Wisp. Dawn 2: Summon a 2-power Wisp.', rating: 6 }),
  card({ id: 'dawn_tend', name: 'Tend', colors: [DAWN], rarity: 'uncommon', type: 'skill', cost: 1, req: { dawn: 2 }, effects: [growWisps(2), blk(4)], charge: rider(DAWN, 2, draw(1)), text: 'Wisps gain 2 power. Gain 4 Block. Dawn 2: Draw 1 card.', rating: 6 }),
  card({ id: 'dawn_dayspring', name: 'Dayspring', colors: [DAWN], rarity: 'common', type: 'attack', cost: 1, req: { dawn: 1 }, effects: [dmg(6, { scale: { per: 'wisps', mult: 2 } })], text: 'Deal 6 damage, plus 2 per Wisp.', rating: 5 }),
  card({ id: 'dawn_seedling_ward', name: 'Seedling Ward', colors: [DAWN], rarity: 'common', type: 'skill', cost: 2, req: { dawn: 2 }, effects: [blk(11), summon(1)], text: 'Gain 11 Block. Summon a 1-power Wisp.', rating: 6 }),
  card({ id: 'dawn_sunrise_choir', name: 'Sunrise Choir', colors: [DAWN], rarity: 'rare', type: 'skill', cost: 2, req: { dawn: 5 }, effects: [summon(3), summon(3), summon(3)], fade: true, text: 'Summon three 3-power Wisps. Fade.', rating: 9 }),
  card({ id: 'dawn_ancient_bloom', name: 'Ancient Bloom', colors: [DAWN], rarity: 'rare', type: 'power', cost: 1, req: { dawn: 6 }, effects: [st('wispGrowth', 2)], text: 'At the start of your turn, Wisps gain 2 power.', rating: 9 }),
  card({ id: 'dawn_halo', name: 'Halo of Dawn', colors: [DAWN], rarity: 'rare', type: 'skill', cost: 1, req: { dawn: 4 }, effects: [heal(8), blk(8)], fade: true, text: 'Heal 8 HP. Gain 8 Block. Fade.', rating: 8 }),
];

// ---------------------------------------------------------------------------
// Noon: chains and burst.
// ---------------------------------------------------------------------------
const noon: CardDef[] = [
  card({ id: 'noon_sunglint', name: 'Sunglint', colors: [NOON], rarity: 'common', type: 'attack', cost: 0, req: { noon: 1 }, effects: [dmg(3), streak(3, draw(1))], text: 'Deal 3 damage. Streak 3: Draw 1 card.', rating: 6 }),
  card({ id: 'noon_zenith_cut', name: 'Zenith Cut', colors: [NOON], rarity: 'common', type: 'attack', cost: 1, req: { noon: 2 }, effects: [dmg(4, { times: 2 })], charge: rider(NOON, 2, dmg(4)), text: 'Deal 4 damage twice. Noon 2: Deal 4 damage again.', rating: 6 }),
  card({ id: 'noon_flare', name: 'Flare', colors: [NOON], rarity: 'common', type: 'attack', cost: 1, req: { noon: 1 }, effects: [dmg(5), exposed(2)], text: 'Deal 5 damage. Apply 2 Exposed.', rating: 6 }),
  card({ id: 'noon_quickstep', name: 'Quickstep', colors: [NOON], rarity: 'common', type: 'skill', cost: 0, req: { noon: 1 }, effects: [blk(3), streak(3, draw(1))], text: 'Gain 3 Block. Streak 3: Draw 1 card.', rating: 5 }),
  card({ id: 'noon_blaze_edge', name: 'Blaze Edge', colors: [NOON], rarity: 'uncommon', type: 'attack', cost: 1, req: { noon: 2 }, effects: [dmg(7), streak(4, dmg(7))], text: 'Deal 7 damage. Streak 4: Deal 7 damage again.', rating: 6 }),
  card({ id: 'noon_glare', name: 'Glare', colors: [NOON], rarity: 'uncommon', type: 'attack', cost: 1, req: { noon: 2 }, effects: [aoe(6)], charge: rider(NOON, 2, exposed(1, 'allFoes')), text: 'Deal 6 damage to all enemies. Noon 2: Apply 1 Exposed to all enemies.', rating: 6 }),
  card({ id: 'noon_high_sun', name: 'High Sun', colors: [NOON], rarity: 'uncommon', type: 'attack', cost: 2, req: { noon: 3 }, effects: [dmg(14), streak(3, energy(1))], text: 'Deal 14 damage. Streak 3: Gain 1 Energy.', rating: 6 }),
  card({ id: 'noon_hundred_flashes', name: 'Hundred Flashes', colors: [NOON], rarity: 'rare', type: 'attack', cost: 1, req: { noon: 5 }, effects: [dmg(0, { target: 'allFoes', scale: { per: 'cardsPlayed', mult: 3 } })], text: 'Deal 3 damage to all enemies per card played this turn.', rating: 8 }),
  card({ id: 'noon_solar_flurry', name: 'Solar Flurry', colors: [NOON], rarity: 'rare', type: 'attack', cost: 1, req: { noon: 4 }, effects: [dmg(3, { times: 4 })], text: 'Deal 3 damage 4 times.', rating: 8 }),
  card({ id: 'noon_fervor', name: 'Noonday Fervor', colors: [NOON], rarity: 'rare', type: 'power', cost: 1, req: { noon: 6 }, effects: [st('strength', 2)], text: 'Gain 2 Strength.', rating: 8 }),
];

// ---------------------------------------------------------------------------
// Gloam: sacrifice and attrition.
// ---------------------------------------------------------------------------
const gloam: CardDef[] = [
  card({ id: 'gloam_ashen_bargain', name: 'Ashen Bargain', colors: [GLOAM], rarity: 'common', type: 'skill', cost: 0, req: { gloam: 1 }, toll: 2, effects: [draw(2), energy(1)], text: 'Toll 2. Draw 2 cards. Gain 1 Energy.', rating: 6 }),
  card({ id: 'gloam_lengthening_shadow', name: 'Lengthening Shadow', colors: [GLOAM], rarity: 'uncommon', type: 'attack', cost: 1, req: { gloam: 2 }, effects: [dmg(5), wither(3)], charge: rider(GLOAM, 2, wither(3)), text: 'Deal 5 damage. Apply 3 Wither. Gloam 2: Apply 3 more Wither.', rating: 7 }),
  card({ id: 'gloam_last_light', name: 'Last Light', colors: [GLOAM], rarity: 'common', type: 'attack', cost: 1, req: { gloam: 1 }, fade: true, effects: [dmg(12)], text: 'Deal 12 damage. Fade.', rating: 6 }),
  card({ id: 'gloam_smolder', name: 'Smolder', colors: [GLOAM], rarity: 'common', type: 'skill', cost: 1, req: { gloam: 1 }, effects: [wither(5)], text: 'Apply 5 Wither.', rating: 6 }),
  card({ id: 'gloam_blood_lantern', name: 'Blood Lantern', colors: [GLOAM], rarity: 'common', type: 'attack', cost: 1, req: { gloam: 2 }, toll: 2, effects: [dmg(14)], text: 'Toll 2. Deal 14 damage.', rating: 6 }),
  card({ id: 'gloam_dimming', name: 'Dimming', colors: [GLOAM], rarity: 'uncommon', type: 'skill', cost: 1, req: { gloam: 2 }, effects: [wither(2, 'allFoes'), blk(5)], text: 'Apply 2 Wither to all enemies. Gain 5 Block.', rating: 6 }),
  card({ id: 'gloam_sunset_pact', name: 'Sunset Pact', colors: [GLOAM], rarity: 'uncommon', type: 'attack', cost: 1, req: { gloam: 3 }, toll: 2, effects: [aoe(7)], charge: rider(GLOAM, 2, wither(2, 'allFoes')), text: 'Toll 2. Deal 7 damage to all enemies. Gloam 2: Apply 2 Wither to all enemies.', rating: 6 }),
  card({ id: 'gloam_siphon_dusk', name: 'Siphon Dusk', colors: [GLOAM], rarity: 'common', type: 'attack', cost: 1, req: { gloam: 2 }, effects: [dmg(7), heal(3)], text: 'Deal 7 damage. Heal 3 HP.', rating: 6 }),
  card({ id: 'gloam_final_ember', name: 'Final Ember', colors: [GLOAM], rarity: 'rare', type: 'attack', cost: 1, req: { gloam: 5 }, effects: [dmg(4, { scale: { per: 'targetWither', mult: 3 } })], text: 'Deal 4 damage, plus 3 per Wither on the target.', rating: 8 }),
  card({ id: 'gloam_hourglass', name: 'Hourglass Turned', colors: [GLOAM], rarity: 'rare', type: 'skill', cost: 1, req: { gloam: 4 }, toll: 4, fade: true, effects: [energy(2), draw(3)], text: 'Toll 4. Gain 2 Energy. Draw 3 cards. Fade.', rating: 8 }),
  card({ id: 'gloam_long_dusk', name: 'Long Dusk', colors: [GLOAM], rarity: 'rare', type: 'skill', cost: 2, req: { gloam: 6 }, fade: true, effects: [wither(10)], text: 'Apply 10 Wither. Fade.', rating: 8 }),
];

// ---------------------------------------------------------------------------
// Midnight: foresight and intent control.
// ---------------------------------------------------------------------------
const midnight: CardDef[] = [
  card({ id: 'midnight_starchart', name: 'Starchart', colors: [MID], rarity: 'common', type: 'skill', cost: 0, req: { midnight: 1 }, effects: [foresee(3), draw(1)], text: 'Foresee 3. Draw 1 card.', rating: 6 }),
  card({ id: 'midnight_moonward', name: 'Moonward', colors: [MID], rarity: 'common', type: 'skill', cost: 1, req: { midnight: 1 }, hold: true, effects: [blk(7)], text: 'Hold. Gain 7 Block.', rating: 5 }),
  card({ id: 'midnight_hush', name: 'Hush', colors: [MID], rarity: 'uncommon', type: 'skill', cost: 1, req: { midnight: 2 }, fade: true, effects: [stall()], text: 'Stall an enemy. Fade.', rating: 7 }),
  card({ id: 'midnight_dream_thread', name: 'Dream Thread', colors: [MID], rarity: 'common', type: 'skill', cost: 1, req: { midnight: 2 }, hold: true, effects: [draw(2)], text: 'Hold. Draw 2 cards.', rating: 6 }),
  card({ id: 'midnight_crescent', name: 'Crescent', colors: [MID], rarity: 'common', type: 'attack', cost: 1, req: { midnight: 1 }, effects: [dmg(7), foresee(2)], text: 'Deal 7 damage. Foresee 2.', rating: 5 }),
  card({ id: 'midnight_night_watch', name: 'Night Watch', colors: [MID], rarity: 'uncommon', type: 'skill', cost: 2, req: { midnight: 2 }, effects: [blk(12)], charge: rider(MID, 2, draw(2)), text: 'Gain 12 Block. Midnight 2: Draw 2 cards.', rating: 6 }),
  card({ id: 'midnight_lunar_tide', name: 'Lunar Tide', colors: [MID], rarity: 'uncommon', type: 'attack', cost: 1, req: { midnight: 3 }, effects: [dmg(6)], charge: rider(MID, 3, dmg(10)), text: 'Deal 6 damage. Midnight 3: Deal 10 more damage.', rating: 6 }),
  card({ id: 'midnight_stopped_clock', name: 'Stopped Clock', colors: [MID], rarity: 'rare', type: 'skill', cost: 1, req: { midnight: 5 }, fade: true, effects: [stall('allFoes')], text: 'Stall all enemies. Fade.', rating: 9 }),
  card({ id: 'midnight_prophecy', name: 'Prophecy', colors: [MID], rarity: 'rare', type: 'skill', cost: 1, req: { midnight: 4 }, effects: [foresee(5), draw(2), energy(1)], text: 'Foresee 5. Draw 2 cards. Gain 1 Energy.', rating: 8 }),
  card({ id: 'midnight_moonfall', name: 'Moonfall', colors: [MID], rarity: 'rare', type: 'attack', cost: 2, req: { midnight: 6 }, hold: true, effects: [dmg(12)], charge: rider(MID, 4, dmg(12)), text: 'Hold. Deal 12 damage. Midnight 4: Deal 12 damage again.', rating: 8 }),
];

// ---------------------------------------------------------------------------
// Vigil: lasting defense that hits back.
// ---------------------------------------------------------------------------
const vigil: CardDef[] = [
  card({ id: 'vigil_lantern_guard', name: 'Lantern Guard', colors: [VIGIL], rarity: 'common', type: 'skill', cost: 1, req: { vigil: 1 }, effects: [blk(6), ward()], text: 'Gain 6 Block. Gain Ward.', rating: 6 }),
  card({ id: 'vigil_watchmans_answer', name: "Watchman's Answer", colors: [VIGIL], rarity: 'uncommon', type: 'skill', cost: 1, req: { vigil: 1 }, effects: [blk(4), riposte(2)], charge: rider(VIGIL, 2, riposte(3)), text: 'Gain 4 Block. Gain 2 Riposte. Vigil 2: Gain 3 more Riposte.', rating: 6 }),
  card({ id: 'vigil_bulwark_slam', name: 'Bulwark Slam', colors: [VIGIL], rarity: 'uncommon', type: 'attack', cost: 1, req: { vigil: 2 }, effects: [dmg(0, { scale: { per: 'block', mult: 1 } })], text: 'Deal damage equal to your Block.', rating: 6 }),
  card({ id: 'vigil_hold_the_gate', name: 'Hold the Gate', colors: [VIGIL], rarity: 'common', type: 'skill', cost: 2, req: { vigil: 1 }, effects: [blk(14), ward()], text: 'Gain 14 Block. Gain Ward.', rating: 5 }),
  card({ id: 'vigil_counterguard', name: 'Counterguard', colors: [VIGIL], rarity: 'common', type: 'skill', cost: 1, req: { vigil: 2 }, effects: [blk(5), riposte(2)], text: 'Gain 5 Block. Gain 2 Riposte.', rating: 6 }),
  card({ id: 'vigil_lamplight_bash', name: 'Lamplight Bash', colors: [VIGIL], rarity: 'common', type: 'attack', cost: 1, req: { vigil: 1 }, effects: [dmg(5), blk(3)], text: 'Deal 5 damage. Gain 3 Block.', rating: 5 }),
  card({ id: 'vigil_stance', name: 'Vigilant Stance', colors: [VIGIL], rarity: 'uncommon', type: 'skill', cost: 1, req: { vigil: 3 }, effects: [blk(5), ward()], charge: rider(VIGIL, 2, blk(4)), text: 'Gain 5 Block. Gain Ward. Vigil 2: Gain 4 more Block.', rating: 6 }),
  card({ id: 'vigil_long_watch', name: 'Long Watch', colors: [VIGIL], rarity: 'rare', type: 'skill', cost: 2, req: { vigil: 5 }, effects: [blk(15), ward()], text: 'Gain 15 Block. Gain Ward.', rating: 8 }),
  card({ id: 'vigil_thousand_answers', name: 'Thousand Answers', colors: [VIGIL], rarity: 'rare', type: 'skill', cost: 1, req: { vigil: 4 }, effects: [riposte(6)], text: 'Gain 6 Riposte.', rating: 8 }),
  card({ id: 'vigil_dawnbreak', name: 'Dawnbreak Charge', colors: [VIGIL], rarity: 'rare', type: 'attack', cost: 1, req: { vigil: 6 }, effects: [dmg(0, { scale: { per: 'block', mult: 1.25 } })], text: 'Deal damage equal to 1.25× your Block.', rating: 8 }),
];

// ---------------------------------------------------------------------------
// Gold cards: one per pair for now, each carrying that pair's hook.
// ---------------------------------------------------------------------------
const gold = (id: string, name: string, colors: [string, string], type: CardType, cost: number, effects: Effect[], text: string, extra: Partial<Spec> = {}) =>
  card({
    id: `gold_${id}`,
    name,
    colors,
    rarity: 'uncommon',
    type,
    cost,
    req: { [colors[0]]: 3, [colors[1]]: 3 },
    pips: { [colors[0]]: 1, [colors[1]]: 1 },
    effects,
    text,
    rating: 8,
    ...extra,
  });

const golds: CardDef[] = [
  gold('dawn_noon', 'Chorus of Blades', [DAWN, NOON], 'attack', 1, [dmg(3), summon(2), streak(4, dmg(0, { target: 'front', scale: { per: 'wispPower', mult: 1 } }))], 'Deal 3 damage. Summon a 2-power Wisp. Streak 4: Wisps strike now.'),
  gold('dawn_gloam', 'Compost', [DAWN, GLOAM], 'skill', 1, [growWisps(3), wither(4)], 'Toll 3. Wisps gain 3 power. Apply 4 Wither.', { toll: 3 }),
  gold('dawn_midnight', 'Night Garden', [DAWN, MID], 'skill', 1, [summon(2, 1)], 'Hold. Summon a 2-power Wisp with Grow 1.', { hold: true }),
  gold('dawn_vigil', 'Shelter', [DAWN, VIGIL], 'skill', 2, [blk(8), ward(), summon(2)], 'Gain 8 Block. Gain Ward. Summon a 2-power Wisp.'),
  gold('noon_gloam', 'Burnout', [NOON, GLOAM], 'attack', 1, [dmg(5, { times: 3 })], 'Toll 3. Deal 5 damage 3 times.', { toll: 3 }),
  gold('noon_midnight', 'Perfect Timing', [NOON, MID], 'attack', 1, [stall(), dmg(6)], 'Stall an enemy. Deal 6 damage.'),
  gold('noon_vigil', 'Counterstrike', [NOON, VIGIL], 'skill', 1, [blk(4), riposte(3), streak(3, riposte(3))], 'Gain 4 Block. Gain 3 Riposte. Streak 3: Gain 3 more Riposte.'),
  gold('gloam_midnight', 'Omens', [GLOAM, MID], 'skill', 1, [wither(4), foresee(3)], 'Apply 4 Wither. Foresee 3.'),
  gold('gloam_vigil', "Martyr's Watch", [GLOAM, VIGIL], 'skill', 1, [blk(14), ward()], 'Toll 2. Gain 14 Block. Gain Ward.', { toll: 2 }),
  gold('midnight_vigil', 'Stillness', [MID, VIGIL], 'skill', 2, [blk(6), stall()], 'Gain 6 Block. Stall an enemy.'),
];

// ---------------------------------------------------------------------------
// Colorless Chorus payoffs: the 3- to 5-color reward.
// ---------------------------------------------------------------------------
const colorless: CardDef[] = [
  card({ id: 'prism_lantern', name: 'Prism Lantern', colors: [], rarity: 'common', type: 'skill', cost: 1, effects: [blk(5), chorus(2, draw(1)), chorus(3, energy(1))], text: 'Gain 5 Block. Chorus 2: Draw 1 card. Chorus 3: Gain 1 Energy.', rating: 5 }),
  card({ id: 'prism_five_hour_strike', name: 'Five-Hour Strike', colors: [], rarity: 'common', type: 'attack', cost: 1, effects: [dmg(5), chorus(3, dmg(10))], text: 'Deal 5 damage. Chorus 3: Deal 10 more damage.', rating: 5 }),
  card({ id: 'prism_full_day', name: 'The Full Day', colors: [], rarity: 'rare', type: 'attack', cost: 1, effects: [aoe(8), chorus(3, aoe(8))], text: 'Deal 8 damage to all enemies. Chorus 3: Deal 8 more damage to all enemies.', rating: 6 }),
  card({ id: 'prism_borrowed_light', name: 'Borrowed Light', colors: [], rarity: 'common', type: 'skill', cost: 0, fade: true, effects: [gainCharge(DAWN, 1), gainCharge(NOON, 1), gainCharge(GLOAM, 1), gainCharge(MID, 1), gainCharge(VIGIL, 1)], text: 'Gain 1 Charge of every color. Fade.', rating: 4 }),
];

export const CARDS: CardDef[] = [...basics, ...signatures, ...dawn, ...noon, ...gloam, ...midnight, ...vigil, ...golds, ...colorless];
