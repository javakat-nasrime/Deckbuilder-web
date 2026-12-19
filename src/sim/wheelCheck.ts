/** Gate vs crystal wheel: win rate and floor per starter pair. `npm run sim:wheel -- --runs N` */
import { CONTENT } from '../content/index.js';
import { DEFAULT_RULES, type Ctx, type Rules } from '../engine/rules.js';
import { STRATEGIES, type Strategy } from './draftBot.js';
import { playRun } from './runSim.js';

export const WHEEL_RULES: Rules = { ...DEFAULT_RULES, mana: 'wheel', rewardSlack: Infinity, shopSlack: Infinity };
const WILD1: Rules = { ...WHEEL_RULES, wheelWild: 1 };
const WHEEL_F: Rules = { ...DEFAULT_RULES, mana: 'wheel' };
const WILD1F: Rules = { ...DEFAULT_RULES, mana: 'wheel', wheelWild: 1 };

const arg = (k: string, d: number) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? Number(process.argv[i + 1]) : d;
};
const runs = arg('--runs', 60);
const strat = STRATEGIES.balanced as Strategy;
const rows: string[] = [];
const tot: Record<string, number> = { gate: 0, wheel: 0, wild1: 0, wheelF: 0, wild1F: 0 };
const agg: Record<string, { turns: number; off: number; waste: number }> = {};
for (const st of CONTENT.starters) {
  const out: string[] = [st.id.padEnd(16)];
  for (const [name, rules] of [['gate', DEFAULT_RULES], ['wheel', WHEEL_RULES], ['wild1', WILD1], ['wheelF', WHEEL_F], ['wild1F', WILD1F]] as const) {
    const ctx: Ctx = { content: CONTENT, rules };
    let won = 0;
    let floor = 0;
    for (let i = 0; i < runs; i++) {
      const fights: import('./runSim.js').FightRecord[] = [];
      const r = playRun(ctx, 7000 + i, st.id, strat, fights);
      const a = (agg[name] ??= { turns: 0, off: 0, waste: 0 });
      for (const f of fights) {
        a.turns += f.stats?.turns ?? 0;
        a.off += f.stats?.offColorPips ?? 0;
        a.waste += f.stats?.crystalsWasted ?? 0;
      }
      won += r.won ? 1 : 0;
      floor += r.floor;
    }
    tot[name] = (tot[name] ?? 0) + won;
    out.push(`${name} ${((100 * won) / runs).toFixed(0).padStart(3)}% floor ${(floor / runs).toFixed(1)}`);
  }
  rows.push(out.join('  '));
}
console.log(rows.join('\n'));
const n = runs * CONTENT.starters.length;
for (const k of Object.keys(tot)) {
  const a = agg[k]!;
  if (!a) continue;
  console.log(`${k.padEnd(6)} win ${((100 * tot[k]!) / n).toFixed(1)}%  off-colour pips/turn ${(a.off / a.turns).toFixed(2)}  unspent/turn ${(a.waste / a.turns).toFixed(2)}`);
}
