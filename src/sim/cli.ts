/**
 * Balance simulator CLI.
 *
 *   npm run sim -- [experiment] [--runs N] [--seed S] [--out DIR]
 *
 * Experiments:
 *   formulas  4 Attunement formulas x thin/balanced/thick drafting (default)
 *   pairs     win rate and progress per starting color pair
 *   slack     reward filtering slack 0 / 1 / 2 / off
 *   channel   Channel off / 1 per turn / unlimited
 *
 * Every cell uses the same seeds and starters, so differences between cells
 * come from the rules, not from luck.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONTENT } from '../content/index.js';
import { DEFAULT_RULES, type AttunementFormula, type Ctx, type Rules } from '../engine/rules.js';
import { STRATEGIES, type Strategy } from './draftBot.js';
import { playRun, summarizeResults, type RunResult, type Summary } from './runSim.js';

interface Cell {
  label: string;
  rules: Rules;
  strategy: Strategy;
  starters?: string[];
}

function parseArgs(argv: string[]) {
  const out = { experiment: 'formulas', runs: 200, seed: 1, outDir: 'sim-out' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] as string;
    if (a === '--runs') out.runs = Number(argv[++i]);
    else if (a === '--seed') out.seed = Number(argv[++i]);
    else if (a === '--out') out.outDir = String(argv[++i]);
    else if (!a.startsWith('--')) out.experiment = a;
  }
  return out;
}

function cells(experiment: string): Cell[] {
  const base = DEFAULT_RULES;
  const bal = STRATEGIES.balanced as Strategy;
  switch (experiment) {
    case 'formulas': {
      const formulas: AttunementFormula[] = ['weighted', 'raw', 'share', 'highwater'];
      const out: Cell[] = [];
      for (const f of formulas)
        for (const s of Object.values(STRATEGIES)) out.push({ label: `${f} / ${s.name}`, rules: { ...base, attunement: f }, strategy: s });
      return out;
    }
    case 'pairs':
      return CONTENT.starters.map((st) => ({ label: st.name, rules: base, strategy: bal, starters: [st.id] }));
    case 'slack':
      return [0, 1, 2, Infinity].map((k) => ({ label: `slack ${k === Infinity ? 'off' : k}`, rules: { ...base, rewardSlack: k }, strategy: bal }));
    case 'channel':
      return [0, 1, 99].map((k) => ({ label: `channel ${k === 99 ? 'unlimited' : k}`, rules: { ...base, channelPerTurn: k }, strategy: bal }));
    default:
      throw new Error(`unknown experiment ${experiment}`);
  }
}

const pct = (x: number) => `${(100 * x).toFixed(1)}%`;
const f1 = (x: number) => x.toFixed(1);
const f2 = (x: number) => x.toFixed(2);

export function toMarkdown(title: string, rows: Summary[]): string {
  const head = ['Config', 'Runs', 'Win', 'Avg floor', 'Deck', 'Removed', 'Main Att.', 'Gated in hand', 'Turns w/ gated', 'Gated in deck', 'Channel/fight', 'Charge/fight'];
  const lines = [`### ${title}`, '', `| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`];
  for (const r of rows)
    lines.push(
      `| ${[r.label, r.runs, pct(r.winRate), f1(r.avgFloor), f1(r.avgDeck), f1(r.avgRemoved), f1(r.avgMainAttunement), pct(r.gatedCardRate), pct(r.gatedTurnRate), f2(r.avgGatedInDeck), f2(r.channelsPerCombat), f2(r.chargePerCombat)].join(' | ')} |`,
    );
  return lines.join('\n');
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const list = cells(args.experiment);
  const summaries: Summary[] = [];
  const raw: Record<string, RunResult[]> = {};
  const t0 = Date.now();
  for (const cell of list) {
    const ctx: Ctx = { content: CONTENT, rules: cell.rules };
    const starters = cell.starters ?? CONTENT.starters.map((s) => s.id);
    const rs: RunResult[] = [];
    for (let i = 0; i < args.runs; i++) {
      const starter = starters[i % starters.length] as string;
      rs.push(playRun(ctx, args.seed + i, starter, cell.strategy));
    }
    raw[cell.label] = rs;
    summaries.push(summarizeResults(cell.label, rs));
    process.stderr.write(`${cell.label}: done\n`);
  }
  const md = toMarkdown(`${args.experiment} (${args.runs} runs per row, seeds ${args.seed}-${args.seed + args.runs - 1})`, summaries);
  console.log(md);
  console.log(`\n_${((Date.now() - t0) / 1000).toFixed(1)}s_`);
  mkdirSync(args.outDir, { recursive: true });
  writeFileSync(join(args.outDir, `${args.experiment}.md`), md + '\n');
  writeFileSync(join(args.outDir, `${args.experiment}.json`), JSON.stringify({ summaries, raw }, null, 1));
}

main();
