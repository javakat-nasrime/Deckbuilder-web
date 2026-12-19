import { describe, expect, it } from 'vitest';
import { applyAction, checkPlay, incomingDamage, legalActions, step } from '../src/engine/combat.js';
import type { CardDef } from '../src/engine/types.js';
import { TEST_CONTENT, addCard, ctxWith, enemy, setup, uidOf } from './helpers.js';

const play = (s: Parameters<typeof step>[0], ctx: Parameters<typeof step>[1], id: string, opts: { useCharge?: boolean; target?: number } = {}) =>
  step(s, ctx, { type: 'play', uid: uidOf(s, id), target: opts.target ?? enemy(s).uid, useCharge: opts.useCharge ?? false });

describe('Energy and the Attunement gate', () => {
  it('pays Energy and deals damage', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['noon_sunstrike'] });
    play(s, ctx, 'noon_sunstrike');
    expect(s.energy).toBe(2);
    expect(enemy(s).hp).toBe(94);
  });

  it('blocks a card below its requirement and allows it at the requirement', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['noon_zenith_cut'], attunement: { noon: 1 } });
    expect(checkPlay(s, ctx, uidOf(s, 'noon_zenith_cut'), enemy(s).uid)).toEqual({ ok: false, reason: 'gate' });
    const t = setup(ctx, { hand: ['noon_zenith_cut'], attunement: { noon: 2 } });
    expect(checkPlay(t, ctx, uidOf(t, 'noon_zenith_cut'), enemy(t).uid)).toEqual({ ok: true });
  });

  it('refuses a card it cannot afford', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['vigil_hold_the_gate'], attunement: { vigil: 1 }, energy: 1 });
    expect(checkPlay(s, ctx, uidOf(s, 'vigil_hold_the_gate'))).toEqual({ ok: false, reason: 'energy' });
  });
});

describe('Channel', () => {
  it('discards a gated card for Charge, once per turn by default', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['noon_high_sun', 'noon_zenith_cut'] });
    step(s, ctx, { type: 'channel', uid: uidOf(s, 'noon_high_sun'), mode: 'charge' });
    expect(s.charge.noon).toBe(1);
    expect(s.hand.map((c) => c.defId)).toEqual(['noon_zenith_cut']);
    expect(() => step(s, ctx, { type: 'channel', uid: uidOf(s, 'noon_zenith_cut'), mode: 'draw' })).toThrow();
  });

  it('can draw instead, and cannot Channel a playable card', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['noon_high_sun', 'noon_sunstrike'], draw: ['noon_parry'] });
    expect(() => step(s, ctx, { type: 'channel', uid: uidOf(s, 'noon_sunstrike'), mode: 'draw' })).toThrow();
    step(s, ctx, { type: 'channel', uid: uidOf(s, 'noon_high_sun'), mode: 'draw' });
    expect(s.hand.map((c) => c.defId).sort()).toEqual(['noon_parry', 'noon_sunstrike']);
  });

  it('is disabled when channelPerTurn is 0', () => {
    const ctx = ctxWith({ channelPerTurn: 0 });
    const s = setup(ctx, { hand: ['noon_high_sun'] });
    expect(legalActions(s, ctx).filter((a) => a.type === 'channel')).toHaveLength(0);
  });
});

describe('Charge and riders', () => {
  it('needs Charge from earlier cards; a card does not fund its own rider', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['noon_zenith_cut', 'noon_sunstrike', 'noon_parry'], attunement: { noon: 2 } });
    expect(() => play(s, ctx, 'noon_zenith_cut', { useCharge: true })).toThrow();
    play(s, ctx, 'noon_sunstrike');
    play(s, ctx, 'noon_parry');
    expect(s.charge.noon).toBe(2);
    const before = enemy(s).hp;
    play(s, ctx, 'noon_zenith_cut', { useCharge: true });
    expect(before - enemy(s).hp).toBe(12);
    expect(s.charge.noon).toBe(1); // 2 spent, then +1 from Zenith Cut itself
  });

  it('chargeSelfFunds lets the card count toward its own rider', () => {
    const ctx = ctxWith({ chargeSelfFunds: true });
    const s = setup(ctx, { hand: ['noon_sunstrike', 'noon_zenith_cut'], attunement: { noon: 2 } });
    play(s, ctx, 'noon_sunstrike');
    play(s, ctx, 'noon_zenith_cut', { useCharge: true });
    expect(s.charge.noon).toBe(0);
  });

  it('empties at end of turn except Midnight; 1 leftover Noon Charge converts to nothing', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['noon_parry', 'vigil_steady', 'midnight_nightcloak'], enemies: ['dummy_idle'] });
    play(s, ctx, 'noon_parry');
    play(s, ctx, 'vigil_steady');
    play(s, ctx, 'midnight_nightcloak');
    step(s, ctx, { type: 'endTurn' });
    expect(enemy(s).hp).toBe(100); // Noon converts 1 per 2 Charge
    expect(s.charge.noon).toBeUndefined();
    expect(s.charge.vigil).toBeUndefined();
    expect(s.charge.midnight).toBe(1);
  });

  it('Noon converts 4 leftover Charge to 2 damage; Vigil converts 3 to 1 Block', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['noon_sunglint', 'noon_sunglint', 'noon_quickstep', 'noon_quickstep'], attunement: { noon: 1 }, enemies: ['dummy_idle'] });
    for (let i = 0; i < 2; i++) play(s, ctx, 'noon_sunglint');
    for (let i = 0; i < 2; i++) play(s, ctx, 'noon_quickstep');
    expect(s.charge.noon).toBe(4);
    const before = enemy(s).hp;
    step(s, ctx, { type: 'endTurn' });
    expect(before - enemy(s).hp).toBe(2);
    const v = setup(ctx, { hand: ['vigil_lanternswing', 'vigil_lanternswing', 'vigil_lanternswing'], hp: 50 });
    for (let i = 0; i < 3; i++) play(v, ctx, 'vigil_lanternswing');
    step(v, ctx, { type: 'endTurn' });
    expect(v.player.hp).toBe(41); // 10 damage - 1 Block from 3 Vigil Charge
  });

  it('Midnight Charge carries over and caps at 6', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['prism_borrowed_light'], enemies: ['dummy_idle'], energy: 9 });
    s.charge.midnight = 5;
    play(s, ctx, 'prism_borrowed_light');
    expect(s.charge.midnight).toBe(6);
    s.hand = [{ uid: 900, defId: 'midnight_nightcloak' }];
    play(s, ctx, 'midnight_nightcloak');
    expect(s.charge.midnight).toBe(6);
    step(s, ctx, { type: 'endTurn' });
    expect(s.charge.midnight).toBe(6);
  });

  it('gold cards give 1 Charge of each color; colorless cards give none', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['gold_noon_vigil', 'prism_lantern'], attunement: { noon: 3, vigil: 3 } });
    play(s, ctx, 'gold_noon_vigil');
    expect(s.charge).toEqual({ noon: 1, vigil: 1 });
    play(s, ctx, 'prism_lantern');
    expect(s.charge).toEqual({ noon: 1, vigil: 1 });
  });

  it('Gloam HP payment is refused when it would be lethal', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['gloam_lengthening_shadow'], attunement: { gloam: 2 }, hp: 4 });
    expect(() => play(s, ctx, 'gloam_lengthening_shadow', { useCharge: true })).toThrow();
  });

  it('Dawn Charge from Wisps at turn start can pay a rider that turn', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['dawn_sparrow_song', 'dawn_first_light'], attunement: { dawn: 2 }, enemies: ['dummy_idle'], energy: 5 });
    play(s, ctx, 'dawn_sparrow_song');
    play(s, ctx, 'dawn_first_light');
    step(s, ctx, { type: 'endTurn' });
    expect(s.charge.dawn).toBe(2); // 2 Wisps
    s.hand = [{ uid: 901, defId: 'dawn_first_light' }];
    play(s, ctx, 'dawn_first_light', { useCharge: true });
    expect(s.wisps.at(-1)?.grow).toBe(1);
  });

  it('Vigil Charge Block lands before the enemy attacks', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['vigil_lanternswing', 'vigil_lanternswing'], hp: 50 });
    play(s, ctx, 'vigil_lanternswing');
    play(s, ctx, 'vigil_lanternswing');
    step(s, ctx, { type: 'endTurn' });
    expect(s.player.hp).toBe(41); // 10 damage - 1 Block from 2 Vigil Charge
  });

  it('Gloam may pay 2 HP per missing Charge', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['gloam_lengthening_shadow'], attunement: { gloam: 2 }, hp: 30 });
    play(s, ctx, 'gloam_lengthening_shadow', { useCharge: true });
    expect(s.player.hp).toBe(26);
    expect(enemy(s).status.wither).toBe(6);
  });

  it('Dawn gains 1 Charge per Wisp at turn start', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['dawn_first_light'], attunement: { dawn: 1 }, enemies: ['dummy_idle'] });
    play(s, ctx, 'dawn_first_light');
    step(s, ctx, { type: 'endTurn' });
    expect(s.charge.dawn).toBe(1);
  });
});

describe('Wisps', () => {
  it('strike the front enemy at end of turn, grow, and cap at 3', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['dawn_sparrow_song', 'dawn_first_light', 'dawn_first_light'], attunement: { dawn: 2 }, energy: 4, enemies: ['dummy_idle'] });
    play(s, ctx, 'dawn_sparrow_song');
    play(s, ctx, 'dawn_first_light');
    play(s, ctx, 'dawn_first_light', { useCharge: true }); // 2 Dawn Charge -> Grow 1
    expect(s.wisps).toEqual([
      { power: 3, grow: 0 },
      { power: 2, grow: 0 },
      { power: 2, grow: 1 },
    ]);
    step(s, ctx, { type: 'endTurn' });
    expect(enemy(s).hp).toBe(93);
    expect(s.wisps[2]?.power).toBe(3); // grew at turn start
    s.hand = [{ uid: 999, defId: 'dawn_first_light' }];
    play(s, ctx, 'dawn_first_light');
    expect(s.wisps).toHaveLength(3);
    expect(s.wisps.map((w) => w.power)).toEqual([3, 4, 3]); // weakest (first 2-power) gained 2
  });

  it('take area damage once per move, not once per hit', () => {
    const ctx = ctxWith();
    ctx.content.enemies.dummy_aoe2 = { ...ctx.content.enemies.dummy_aoe!, id: 'dummy_aoe2', moves: [{ id: 'aoe2', name: 'AoE x2', effects: [{ type: 'damage', amount: 3, times: 2, target: 'allFoes' }] }] };
    const s = setup(ctx, { hand: ['sig_dawn_gloam'], enemies: ['dummy_aoe2'] });
    play(s, ctx, 'sig_dawn_gloam'); // 4-power Wisp
    step(s, ctx, { type: 'endTurn' });
    expect(s.wisps.map((w) => w.power)).toEqual([1]); // 4 - 3, not 4 - 3 - 3
  });

  it('take damage from area attacks and die at 0 power', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['dawn_first_light'], attunement: { dawn: 1 }, enemies: ['dummy_aoe'] });
    play(s, ctx, 'dawn_first_light');
    step(s, ctx, { type: 'endTurn' });
    expect(s.wisps).toHaveLength(0);
  });
});

describe('Keywords', () => {
  it('Streak counts the current card', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['noon_parry', 'noon_parry', 'noon_sunglint'], attunement: { noon: 1 }, draw: ['noon_sunstrike'] });
    play(s, ctx, 'noon_parry');
    play(s, ctx, 'noon_parry');
    play(s, ctx, 'noon_sunglint'); // 3rd card: Streak 3 draws
    expect(s.hand.map((c) => c.defId)).toEqual(['noon_sunstrike']);
  });

  it('cardsPlayed scaling includes the current card', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['noon_sunglint', 'noon_sunglint', 'noon_sunglint', 'noon_hundred_flashes'], attunement: { noon: 5 } });
    for (let i = 0; i < 3; i++) play(s, ctx, 'noon_sunglint');
    const before = enemy(s).hp;
    play(s, ctx, 'noon_hundred_flashes');
    expect(before - enemy(s).hp).toBe(12); // 4th card: 3 x 4
  });

  it('Exposed adds 50% to your damage', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['noon_flare', 'noon_sunstrike'], attunement: { noon: 1 } });
    play(s, ctx, 'noon_flare');
    play(s, ctx, 'noon_sunstrike');
    expect(enemy(s).hp).toBe(100 - 5 - 9);
  });

  it('Toll costs HP and blocks the card at low HP', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['gloam_blood_lantern'], attunement: { gloam: 2 }, hp: 20 });
    play(s, ctx, 'gloam_blood_lantern');
    expect(s.player.hp).toBe(18);
    expect(enemy(s).hp).toBe(86);
    const t = setup(ctx, { hand: ['gloam_blood_lantern'], attunement: { gloam: 2 }, hp: 2 });
    expect(checkPlay(t, ctx, uidOf(t, 'gloam_blood_lantern'), enemy(t).uid)).toEqual({ ok: false, reason: 'toll' });
  });

  it('Fade removes the card for the combat; powers also leave the deck', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['gloam_last_light', 'dawn_morning_chorus'], attunement: { gloam: 1, dawn: 2 } });
    play(s, ctx, 'gloam_last_light');
    play(s, ctx, 'dawn_morning_chorus');
    expect(s.fadedPile.map((c) => c.defId)).toEqual(['gloam_last_light', 'dawn_morning_chorus']);
    expect(s.discardPile).toHaveLength(0);
  });

  it('Wither ticks at the end of the enemy turn, ignoring Block, then drops by 1', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['gloam_smolder'], attunement: { gloam: 1 }, enemies: ['dummy_idle'] });
    play(s, ctx, 'gloam_smolder');
    step(s, ctx, { type: 'endTurn' });
    expect(enemy(s).hp).toBe(95);
    expect(enemy(s).status.wither).toBe(4);
  });

  it('Hold keeps the card in hand at end of turn', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['midnight_moonward', 'noon_sunstrike'], enemies: ['dummy_idle'] });
    step(s, ctx, { type: 'endTurn' });
    expect(s.hand.some((c) => c.defId === 'midnight_moonward')).toBe(true);
    expect(s.discardPile.some((c) => c.defId === 'noon_sunstrike') || s.hand.some((c) => c.defId === 'noon_sunstrike')).toBe(true);
  });

  it('Ward keeps Block through the next turn start, once', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['vigil_lantern_guard'], attunement: { vigil: 1 }, enemies: ['dummy_idle'] });
    play(s, ctx, 'vigil_lantern_guard');
    step(s, ctx, { type: 'endTurn' });
    expect(s.player.block).toBe(7); // 1 Vigil Charge converts to nothing
    step(s, ctx, { type: 'endTurn' });
    expect(s.player.block).toBe(0);
  });

  it('Riposte answers each enemy hit, then clears at your turn start', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['vigil_thousand_answers'], attunement: { vigil: 4 } });
    play(s, ctx, 'vigil_thousand_answers');
    step(s, ctx, { type: 'endTurn' });
    expect(enemy(s).hp).toBe(94);
    expect(s.player.status.riposte).toBeUndefined();
  });

  it('Stall skips a normal enemy and keeps its intent queued', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['midnight_hush'], attunement: { midnight: 2 }, hp: 50 });
    const intent = enemy(s).intent;
    play(s, ctx, 'midnight_hush');
    expect(incomingDamage(s, ctx)).toBe(0);
    step(s, ctx, { type: 'endTurn' });
    expect(s.player.hp).toBe(50);
    expect(enemy(s).intent).toBe(intent);
  });

  it('Stall halves a Steadfast enemy instead', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['midnight_hush'], attunement: { midnight: 2 }, hp: 50, enemies: ['dummy_elite'] });
    play(s, ctx, 'midnight_hush');
    expect(incomingDamage(s, ctx)).toBe(5);
    step(s, ctx, { type: 'endTurn' });
    expect(s.player.hp).toBe(45);
  });

  it('Chorus counts distinct colors played this turn, not colorless', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['noon_sunstrike', 'vigil_steady', 'prism_five_hour_strike'], energy: 3 });
    play(s, ctx, 'noon_sunstrike');
    play(s, ctx, 'vigil_steady');
    const before = enemy(s).hp;
    play(s, ctx, 'prism_five_hour_strike'); // only 2 colors: no bonus
    expect(before - enemy(s).hp).toBe(5);
  });

  it('Foresee pauses for a choice, then finishes the card', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['midnight_starchart'], attunement: { midnight: 1 }, draw: ['noon_parry', 'noon_sunstrike', 'noon_high_sun'] });
    play(s, ctx, 'midnight_starchart');
    expect(s.pending?.cards.map((c) => c.defId)).toEqual(['noon_high_sun', 'noon_sunstrike', 'noon_parry']);
    expect(() => step(s, ctx, { type: 'endTurn' })).toThrow();
    const [high, strike, parry] = s.pending!.cards.map((c) => c.uid) as [number, number, number];
    step(s, ctx, { type: 'foresee', discard: [high], top: [parry, strike] });
    expect(s.pending).toBeNull();
    expect(s.hand.map((c) => c.defId)).toEqual(['noon_parry']); // drew the chosen top card
    expect(s.drawPile.map((c) => c.defId)).toEqual(['noon_sunstrike']);
    expect(s.discardPile.map((c) => c.defId).sort()).toEqual(['midnight_starchart', 'noon_high_sun']);
  });
});

describe('Purity and determinism', () => {
  it('applyAction does not mutate its input', () => {
    const ctx = ctxWith();
    const s = setup(ctx, { hand: ['noon_sunstrike'] });
    const snap = JSON.stringify(s);
    const next = applyAction(s, ctx, { type: 'play', uid: uidOf(s, 'noon_sunstrike'), target: enemy(s).uid });
    expect(JSON.stringify(s)).toBe(snap);
    expect(enemy(next).hp).toBe(94);
  });

  it('rejects content with unknown references', async () => {
    const { validateContent } = await import('../src/engine/content.js');
    expect(validateContent(TEST_CONTENT)).toEqual([]);
    const bad: CardDef = { id: 'bad', name: 'Bad', colors: ['noon'], rarity: 'common', type: 'skill', cost: 1, req: { dawn: 1 }, effects: [], text: '', rating: 1 };
    expect(validateContent(addCard(TEST_CONTENT, bad)).length).toBeGreaterThan(0);
  });
});
