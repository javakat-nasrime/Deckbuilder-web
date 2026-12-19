import { describe, expect, it } from 'vitest';
import { checkPlay, createCombat, step } from '../src/engine/combat.js';
import { getCard } from '../src/engine/content.js';
import { ANY, crystalCost, crystalPips, crystalsForTurn, payCrystals } from '../src/engine/crystals.js';
import { CRYSTAL_RULES, DEFAULT_RULES } from '../src/engine/rules.js';
import { TEST_CONTENT, ctxWith } from './helpers.js';

const card = (id: string) => getCard(TEST_CONTENT, id);

describe('crystal mana', () => {
  it('splits crystals by Hour and alternates the odd one', () => {
    const w = { noon: 1, vigil: 1 };
    const t1 = crystalsForTurn(w, 3, 1);
    const t2 = crystalsForTurn(w, 3, 2);
    expect(t1).toHaveLength(3);
    expect(t1.filter((h) => h === 'noon').length + t2.filter((h) => h === 'noon').length).toBe(3);
  });

  it('pays pips in their Hour and the rest with anything', () => {
    const c = card('noon_sunstrike');
    expect(crystalPips(c)).toEqual({ noon: 1 });
    expect(crystalCost(['noon', 'vigil'], c)).toBe(c.cost);
    expect(payCrystals(['vigil', 'noon', 'vigil'], c)).toEqual(['vigil', 'vigil'].slice(0, 3 - c.cost));
  });

  it('charges 2 for a pip with no crystal of its Hour, unless a wild crystal covers it', () => {
    const c = card('noon_sunstrike');
    expect(crystalCost(['vigil', 'vigil', 'vigil'], c)).toBe(c.cost + 1);
    expect(crystalCost(['vigil', ANY], c)).toBe(c.cost);
    expect(() => payCrystals(['vigil'], c)).toThrow();
  });

  it('replaces the gate in combat', () => {
    const ctx = ctxWith({ ...CRYSTAL_RULES, wheelWild: 0 });
    const s = createCombat(ctx, { deck: Array(10).fill('noon_zenith_cut'), hp: 50, maxHp: 50, maxEnergy: 3, attunement: {}, enemies: ['dummy'], seed: 3 });
    expect(s.crystals).toEqual(['noon', 'noon', 'noon']);
    const inst = s.hand[0]!;
    expect(checkPlay(s, ctx, inst.uid, s.enemies[0]!.uid)).toEqual({ ok: true });
    step(s, ctx, { type: 'play', uid: inst.uid, target: s.enemies[0]!.uid });
    expect(s.energy).toBe(3 - card('noon_zenith_cut').cost);
    expect(s.crystals).toHaveLength(s.energy);
  });

  it('leaves the live game on the gate', () => {
    expect(DEFAULT_RULES.mana).toBe('gate');
  });
});
