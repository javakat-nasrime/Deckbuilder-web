import { describe, expect, it } from 'vitest';
import { CONTENT } from '../src/content/index.js';
import { getCard } from '../src/engine/content.js';
import { DEFAULT_RULES, type Rules } from '../src/engine/rules.js';
import { checkRewards } from '../src/sim/rewardCheck.js';
import { replayOpenings } from '../src/sim/openings.js';
import { BOTS, labRunAction } from '../src/sim/colorBots.js';

const ctx = (r: Partial<Rules> = {}) => ({ content: CONTENT, rules: { ...DEFAULT_RULES, ...r } });

// Regression for the first-victory playtest (2026-12-19): the first reward of a
// run offered three locked cards, two from other Hours. These replay the
// opening reward screens of many seeded runs so a later card, color or reward
// change cannot bring that back unnoticed. `npm run sim:rewards` runs the same
// check over 10,000 runs.
describe('opening reward screens', () => {
  it('first 5 screens of 1,500 seeded runs: 3 cards, all playable when taken, all in your Hours', () => {
    const res = checkRewards(ctx(), 1500, 5);
    expect(res.total.screens).toBeGreaterThan(7000);
    expect(res.violations.slice(0, 5)).toEqual([]);
  });

  it('every screen of 150 whole runs keeps the same contract', () => {
    const res = checkRewards(ctx(), 150);
    expect(res.violations.slice(0, 5)).toEqual([]);
  });

  it('the check catches the pre-fix slack of 1', () => {
    const res = checkRewards(ctx({ rewardSlack: 1 }), 300, 5);
    expect(res.total.locked).toBeGreaterThan(0);
    expect(res.violations.length).toBeGreaterThan(0);
  });
});

describe('Hour slots (color lab rule set)', () => {
  it('shows a card of each Hour on every screen and never a locked card', () => {
    const c = ctx({ offerMode: 'slots', baseAttunement: 1, thirdHour: 'paid', rarePity: { start: -0.05, step: 0.01, cap: 0.4 } });
    const rs = replayOpenings({ ctx: c, runs: 300, decide: (r, k) => labRunAction(r, k, BOTS.pair) });
    for (const r of rs)
      for (const s of r.screens) {
        expect(s.offers.length).toBeGreaterThanOrEqual(3); // Sun Compass adds one
        expect(s.offers.some((o) => o.locked)).toBe(false);
        for (const h of s.hours.slice(0, 2)) expect(s.offers.some((o) => getCard(CONTENT, o.id).colors.includes(h))).toBe(true);
      }
  });
});

describe('live color rules (Hour slots, start at 2)', () => {
  it('shows a card of each Hour on every opening screen', () => {
    const res = checkRewards(ctx(), 500, 5);
    expect(res.total.bothHours).toBe(res.total.bothEligible);
  });

  it('Attune adds a third Hour at 2 Attunement and charges gold', async () => {
    const { startRun, stepRun, attunementNow, attunePrice } = await import('../src/engine/run.js');
    const c = ctx();
    const run = startRun(c, { seed: 3, starterId: 'noon_midnight' });
    run.phase = 'shop';
    run.gold = 200;
    const price = attunePrice(run, c);
    stepRun(run, c, { type: 'attune', color: 'dawn' });
    expect(run.colors).toEqual(['noon', 'midnight', 'dawn']);
    expect(run.gold).toBe(200 - price);
    expect(attunementNow(run, c).dawn).toBe(2);
    expect(() => stepRun(run, c, { type: 'attune', color: 'dawn' })).toThrow();
  });
});
