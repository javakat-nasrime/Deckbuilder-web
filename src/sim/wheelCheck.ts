/** Gate vs crystal mana variants: win rate per starter pair. `npm run sim:wheel -- --runs N` */
import { CONTENT } from '../content/index.js';
import { CRYSTAL_DECK_RULES, CRYSTAL_RULES, DEFAULT_RULES, type Ctx, type Rules } from '../engine/rules.js';
import { RULE_SETS } from './colorRuleSets.js';
import { STRATEGIES, type Strategy } from './draftBot.js';
import { playRun, type FightRecord } from './runSim.js';

const arg = (k: string, d: number) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? Number(process.argv[i + 1]) : d;
};
const runs = arg('--runs', 40);
const strat = STRATEGIES.balanced as Strategy;

const REC3 = RULE_SETS.find((r) => r.id === 'rec3')!.rules;

/** name, rules, which Hour of the pair is major (0/1). */
const VARIANTS: [string, Rules, number][] = [
  ['gate', DEFAULT_RULES, 0],
  ['rec3 gate', { ...DEFAULT_RULES, ...REC3 }, 0],
  ['deck+wild', CRYSTAL_DECK_RULES, 0],
  ['2+1 major A', CRYSTAL_RULES, 0],
  ['2+1 major B', CRYSTAL_RULES, 1],
];

const agg = VARIANTS.map(() => ({ won: 0, turns: 0, off: 0, waste: 0, pairs: [] as number[] }));
const lines: string[] = [];
const byMajor: Record<string, Record<string, number[]>> = {};
for (const st of CONTENT.starters) {
  const row = [st.id.padEnd(15)];
  VARIANTS.forEach(([, rules, mi], vi) => {
    const ctx: Ctx = { content: CONTENT, rules };
    let won = 0;
    for (let i = 0; i < runs; i++) {
      const fights: FightRecord[] = [];
      const r = playRun(ctx, 7000 + i, st.id, strat, fights, st.colors[mi]);
      won += r.won ? 1 : 0;
      for (const f of fights) {
        agg[vi]!.turns += f.stats?.turns ?? 0;
        agg[vi]!.off += f.stats?.offColorPips ?? 0;
        agg[vi]!.waste += f.stats?.crystalsWasted ?? 0;
      }
    }
    agg[vi]!.won += won;
    const mj = st.colors[mi]!;
    ((byMajor[VARIANTS[vi]![0]] ??= {})[mj] ??= []).push(won / runs);
    agg[vi]!.pairs.push(won / runs);
    row.push(`${((100 * won) / runs).toFixed(0).padStart(3)}%`);
  });
  lines.push(row.join('  '));
}
console.log(''.padEnd(15) + '  ' + VARIANTS.map((v) => v[0]).join('  '));
console.log(lines.join('\n'));
const n = runs * CONTENT.starters.length;
VARIANTS.forEach(([name], vi) => {
  const a = agg[vi]!;
  const sorted = [...a.pairs].sort((x, y) => x - y);
  const med = (sorted[4]! + sorted[5]!) / 2;
  console.log(
    `${name.padEnd(10)} win ${((100 * a.won) / n).toFixed(1)}%  best/median ${(Math.max(...a.pairs) / med).toFixed(2)}  off-colour pips/turn ${(a.off / a.turns).toFixed(2)}  unspent/turn ${(a.waste / a.turns).toFixed(2)}`,
  );
});
for (const [v, m] of Object.entries(byMajor)) {
  if (!v.startsWith('2+1')) continue;
  console.log(v.padEnd(12), Object.entries(m).map(([h, xs]) => `${h} ${((100 * xs.reduce((a, b) => a + b, 0)) / xs.length).toFixed(0)}%`).join('  '));
}
