/**
 * Color lab: compares complete rule sets for color, Attunement and reward
 * offers. Each rule set runs with drafting bots that play to its strengths
 * (see colorBots.ts). The live game is not changed by anything here.
 *
 *   npm run sim:colors -- screens [--runs 10000] [--sets a,b]
 *   npm run sim:colors -- samples --set ID [--runs 20] [--screens 5]
 *   npm run sim:colors -- runs [--runs 1000] [--sets a,b] [--bots pair,mono,tri] [--out FILE]
 *
 * screens: draft-only replays (fights auto-won) of every reward screen.
 * samples: the first reward screens of sample runs, as card names.
 * runs:    full runs with the combat bot: win rate and floor per pair and plan.
 */
import { writeFileSync } from 'node:fs';
import { startRun, stepRun } from '../engine/run.js';
import { BOTS, labRunAction, type ColorPlan } from './colorBots.js';
import { chooseAction, TURN_LIMIT } from './combatBot.js';
import { LAB_CONTENT, RULE_SETS, ctxFor, startersFor } from './colorRuleSets.js';
import { addScreen, emptyStats, formatScreen, identityOf, replayOpenings, type Identity, type ScreenStats } from './openings.js';

export { LAB_CONTENT, RULE_SETS, ctxFor, startersFor };

// ---------------------------------------------------------------------------

const argv = process.argv.slice(2);
const arg = (k: string) => {
  const i = argv.indexOf(k);
  return i >= 0 ? argv[i + 1] : undefined;
};
const mode = argv[0] && !argv[0].startsWith('--') ? argv[0] : 'screens';
const pickSets = (arg('--sets') ?? arg('--set'))?.split(',');
const sets = pickSets ? RULE_SETS.filter((s) => pickSets.includes(s.id)) : RULE_SETS;
const pct = (a: number, b: number) => `${((100 * a) / (b || 1)).toFixed(1)}%`;

function screensReport() {
  const runs = Number(arg('--runs') ?? 10000);
  const lines: string[] = [];
  const json: Record<string, unknown> = {};
  for (const set of sets) {
    const ctx = ctxFor(set);
    for (const plan of set.bots) {
      const bot = BOTS[plan];
      const rs = replayOpenings({ ctx, runs, starters: startersFor(set), decide: (r, c) => labRunAction(r, c, bot) });
      const first5 = emptyStats();
      const all = emptyStats();
      const per: ScreenStats[] = Array.from({ length: 5 }, emptyStats);
      const ids: Record<Identity, number> = { two: 0, mono: 0, wide: 0, unformed: 0 };
      let distinct5 = 0;
      let reached = 0;
      for (const r of rs) {
        r.screens.forEach((s, i) => {
          addScreen(all, s, ctx.content);
          if (i < 5) {
            addScreen(first5, s, ctx.content);
            addScreen(per[i]!, s, ctx.content);
          }
        });
        distinct5 += new Set(r.screens.slice(0, 5).flatMap((s) => s.offers.map((o) => o.id))).size;
        if (r.identity) {
          ids[r.identity]++;
          reached++;
        }
      }
      const row = {
        set: set.id,
        plan,
        runs,
        screens: all.screens,
        noPlayable: all.noPlayable,
        short: all.short,
        lockedAll: all.locked / (all.offers || 1),
        offHourAll: all.offHour / (all.offers || 1),
        lockedFirst5: first5.locked / (first5.offers || 1),
        bothHoursFirst5: first5.bothHours / (first5.bothEligible || 1),
        distinctFirst5: distinct5 / runs,
        raresFirst5: first5.rares / runs,
        identity: Object.fromEntries(Object.entries(ids).map(([k, v]) => [k, v / (reached || 1)])),
        perScreen: per.map((p) => ({ locked: p.locked / (p.offers || 1), noPlayable: p.noPlayable / (p.screens || 1), both: p.bothHours / (p.bothEligible || 1) })),
      };
      json[`${set.id}/${plan}`] = row;
      lines.push(
        `| ${set.id} | ${plan} | ${all.screens} | ${all.noPlayable} | ${all.short} | ${pct(all.locked, all.offers)} | ${pct(all.offHour, all.offers)} | ${pct(first5.bothHours, first5.bothEligible)} | ${(distinct5 / runs).toFixed(1)} | ${(first5.rares / runs).toFixed(2)} | ${pct(ids.two, reached)} | ${pct(ids.mono, reached)} | ${pct(ids.wide, reached)} | ${pct(ids.unformed, reached)} |`,
      );
      process.stderr.write(`${set.id}/${plan} done\n`);
    }
  }
  console.log(`### Reward screens, draft-only, ${runs} seeded runs per row\n`);
  console.log('| Set | Bot | Screens | No playable card | Fewer than 3 cards | Locked | Off-Hour | First 5: both Hours shown | First 5: distinct cards | First 5: rares | Act 1 two-Hour | mono | wide | unformed |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  console.log(lines.join('\n'));
  const out = arg('--out');
  if (out) writeFileSync(out, JSON.stringify(json, null, 1));
}

function samples() {
  const runs = Number(arg('--runs') ?? 20);
  const screens = Number(arg('--screens') ?? 5);
  for (const set of sets) {
    const ctx = ctxFor(set);
    const bot = BOTS[set.bots[0]!];
    const rs = replayOpenings({ ctx, runs, seed: Number(arg('--seed') ?? 101), screens, starters: startersFor(set), decide: (r, c) => labRunAction(r, c, bot) });
    console.log(`### ${set.name}\n`);
    for (const r of rs) {
      const st = LAB_CONTENT.starters.find((s) => s.id === r.starterId)!;
      console.log(`**Run ${r.seed}, ${st.name}**\n`);
      for (const s of r.screens) console.log(`- ${formatScreen(s, ctx.content)}`);
      console.log('');
    }
  }
}

interface FullRun {
  set: string;
  plan: ColorPlan;
  seed: number;
  starterId: string;
  won: boolean;
  floor: number;
  hours: string[];
  act1Identity: Identity | null;
}

function fullRuns() {
  const runs = Number(arg('--runs') ?? 1000);
  const plans = arg('--bots')?.split(',') as ColorPlan[] | undefined;
  const results: FullRun[] = [];
  for (const set of sets) {
    const ctx = ctxFor(set);
    const starters = startersFor(set);
    for (const plan of set.bots) {
      if (plans && !plans.includes(plan) && !(plan === 'open' && plans.includes('pair'))) continue;
      const bot = BOTS[plan];
      for (let i = 0; i < runs; i++) {
        const seed = Number(arg('--seed') ?? 1) + i;
        const run = startRun(ctx, { seed, starterId: starters[i % starters.length] as string });
        let act1Identity: Identity | null = null;
        let guard = 0;
        while (run.phase !== 'won' && run.phase !== 'lost') {
          if (++guard > 200000) throw new Error('run did not finish');
          const act = run.act;
          if (run.phase === 'combat' && run.combat) {
            const cb = run.combat;
            if (cb.turn > TURN_LIMIT) cb.player.hp = 0;
            stepRun(run, ctx, { type: 'combat', action: cb.turn > TURN_LIMIT ? { type: 'endTurn' } : chooseAction(cb, ctx) });
          } else stepRun(run, ctx, labRunAction(run, ctx, bot));
          if (act === 1 && run.act === 2 && act1Identity === null) act1Identity = identityOf(run, ctx).identity;
        }
        const floor = (run.act - 1) * 15 + run.nodeIndex + (run.phase === 'won' ? 1 : 0);
        results.push({ set: set.id, plan, seed, starterId: run.starterId, won: run.phase === 'won', floor, hours: [...run.colors], act1Identity });
      }
      process.stderr.write(`${set.id}/${plan} done\n`);
    }
  }
  const out = arg('--out') ?? 'sim-out/color-runs.json';
  writeFileSync(out, JSON.stringify(results));
  console.log(`wrote ${results.length} runs to ${out}`);
}

if (process.argv[1]?.endsWith('colorLab.ts')) {
  if (mode === 'screens') screensReport();
  else if (mode === 'samples') samples();
  else if (mode === 'runs') fullRuns();
  else throw new Error(`unknown mode ${mode}`);
}

