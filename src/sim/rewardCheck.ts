/**
 * Standing check on what players see on reward screens. Replays the reward
 * screens of many seeded runs (draft only: fights are auto-won, see
 * openings.ts) under the live rules and content, and fails if any screen
 * breaks the offer contract:
 *
 * - every screen shows 3 cards and at least one is playable,
 * - no offered card is locked after taking it,
 * - no offered card is outside the run's Hours.
 *
 *   npm run sim:rewards -- [--runs 10000] [--screens 5|all]
 *
 * Run it after any change to cards, colors, Attunement or reward rules. Exit
 * code 1 on a violation, with the first offending screens printed.
 */
import { CONTENT } from '../content/index.js';
import { DEFAULT_RULES, type Ctx } from '../engine/rules.js';
import { ECONOMY } from '../engine/run.js';
import { chooseRunAction, STRATEGIES, type Strategy } from './draftBot.js';
import { addScreen, emptyStats, formatScreen, replayOpenings, type OpeningRun, type ScreenStats } from './openings.js';

export interface CheckResult {
  perScreen: ScreenStats[];
  total: ScreenStats;
  violations: { seed: number; starterId: string; line: string }[];
}

export function checkRewards(ctx: Ctx, runs: number, screens?: number, seed = 1): CheckResult {
  const strat = STRATEGIES.balanced as Strategy;
  const rs: OpeningRun[] = replayOpenings({ ctx, runs, seed, screens, decide: (r, c) => chooseRunAction(r, c, strat) });
  const perScreen: ScreenStats[] = [];
  const total = emptyStats();
  const violations: CheckResult['violations'] = [];
  for (const r of rs) {
    r.screens.forEach((s, i) => {
      perScreen[i] ??= emptyStats();
      addScreen(perScreen[i]!, s, ctx.content, ECONOMY.offers);
      addScreen(total, s, ctx.content, ECONOMY.offers);
      const bad = s.offers.length < ECONOMY.offers || !s.offers.some((o) => !o.locked) || s.offers.some((o) => o.locked || o.offHour);
      if (bad) violations.push({ seed: r.seed, starterId: r.starterId, line: formatScreen(s, ctx.content) });
    });
  }
  return { perScreen, total, violations };
}

if (process.argv[1]?.endsWith('rewardCheck.ts')) {
  const argv = process.argv.slice(2);
  const arg = (k: string) => {
    const i = argv.indexOf(k);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const runs = Number(arg('--runs') ?? 10000);
  const sc = arg('--screens') ?? '5';
  const res = checkRewards({ content: CONTENT, rules: DEFAULT_RULES }, runs, sc === 'all' ? undefined : Number(sc));
  const pct = (a: number, b: number) => `${((100 * a) / (b || 1)).toFixed(1)}%`;
  const show = sc === 'all' ? res.perScreen.slice(0, 12) : res.perScreen;
  console.log(`Reward screens of ${runs} seeded runs (draft only).\n`);
  console.log('| Reward screen | Screens | Fewer than 3 cards | No playable card | Locked after taking | Outside your Hours | Both Hours shown |');
  console.log('|---|---|---|---|---|---|---|');
  show.forEach((s, i) => console.log(`| ${i + 1} | ${s.screens} | ${s.short} | ${s.noPlayable} | ${pct(s.locked, s.offers)} | ${pct(s.offHour, s.offers)} | ${pct(s.bothHours, s.bothEligible)} |`));
  const t = res.total;
  console.log(`| all | ${t.screens} | ${t.short} | ${t.noPlayable} | ${pct(t.locked, t.offers)} | ${pct(t.offHour, t.offers)} | ${pct(t.bothHours, t.bothEligible)} |`);
  if (res.violations.length) {
    console.log(`\nFAIL: ${res.violations.length} screens break the offer contract. First 10:`);
    for (const v of res.violations.slice(0, 10)) console.log(`- seed ${v.seed} ${v.starterId}: ${v.line}`);
    process.exit(1);
  }
  console.log('\nPASS: every screen shows 3 cards, all playable when taken, all in your Hours.');
}
