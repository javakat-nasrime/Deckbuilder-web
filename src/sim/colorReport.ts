/**
 * Summarize color lab full runs (`npm run sim:colors -- runs`).
 *
 *   npx tsx src/sim/colorReport.ts FILE...
 *
 * Per rule set and bot: runs, win rate, average floor. For the pair bot (or
 * the open bot in 'lead' sets): win rate per final pair and the ratio of the
 * best pair to the median pair. For the tri bot: share of runs that ended
 * with 3+ Hours and their win rate.
 */
import { readFileSync } from 'node:fs';

interface FullRun {
  set: string;
  plan: string;
  seed: number;
  starterId: string;
  won: boolean;
  floor: number;
  hours: string[];
}

const rows: FullRun[] = process.argv.slice(2).flatMap((f) => JSON.parse(readFileSync(f, 'utf8')) as FullRun[]);
const sets = [...new Set(rows.map((r) => r.set))];
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? (s[m] as number) : ((s[m - 1] as number) + (s[m] as number)) / 2;
};
const win = (rs: FullRun[]) => rs.filter((r) => r.won).length / (rs.length || 1);
const floor = (rs: FullRun[]) => rs.reduce((a, r) => a + r.floor, 0) / (rs.length || 1);

console.log('| Set | Two-color win | floor | Mono win | floor | 3+ Hour bot win | floor | ended 3+ Hours | win when 3+ | Pair win range | Best / median pair | Best / median floor |');
console.log('|---|---|---|---|---|---|---|---|---|---|---|---|');
const json: Record<string, unknown> = {};
for (const set of sets) {
  const of = (p: string) => rows.filter((r) => r.set === set && r.plan === p);
  const two = of('pair').length ? of('pair') : of('open');
  const mono = of('mono');
  const tri = of('tri');
  const tri3 = tri.filter((r) => r.hours.length >= 3);
  const byPair = new Map<string, FullRun[]>();
  for (const r of two) {
    const k = r.hours.slice(0, 2).sort().join('+');
    byPair.set(k, [...(byPair.get(k) ?? []), r]);
  }
  const pairs = [...byPair.entries()].filter(([, rs]) => rs.length >= 30);
  const wins = pairs.map(([, rs]) => win(rs));
  const floors = pairs.map(([, rs]) => floor(rs));
  const medW = median(wins);
  const medF = median(floors);
  json[set] = Object.fromEntries(pairs.map(([k, rs]) => [k, { n: rs.length, win: win(rs), floor: floor(rs) }]));
  console.log(
    `| ${set} | ${pct(win(two))} | ${floor(two).toFixed(1)} | ${pct(win(mono))} | ${floor(mono).toFixed(1)} | ${pct(win(tri))} | ${floor(tri).toFixed(1)} | ${pct(tri3.length / (tri.length || 1))} | ${pct(win(tri3))} | ${pct(Math.min(...wins))}-${pct(Math.max(...wins))} | ${(Math.max(...wins) / (medW || 1e-9)).toFixed(2)} | ${(Math.max(...floors) / medF).toFixed(2)} |`,
  );
}
console.log('\n```json\n' + JSON.stringify(json, null, 1) + '\n```');
