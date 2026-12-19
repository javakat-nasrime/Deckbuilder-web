/**
 * Enemy report: how each encounter plays out inside full simulated runs.
 *
 *   npm run sim:enemies -- [--runs N] [--seed S] [--decks FILE]
 *
 * Prints, per encounter: fights, loss rate, turns and HP lost (share of max
 * HP). With --decks, also writes the deck each run carried into the first
 * fight of every act, for `npm run audit -- --act N --decks FILE`.
 */
import { writeFileSync } from 'node:fs';
import { CONTENT } from '../content/index.js';
import { DEFAULT_RULES, type Ctx } from '../engine/rules.js';
import { STRATEGIES, type Strategy } from './draftBot.js';
import { playRun, type FightRecord } from './runSim.js';

const argv = process.argv.slice(2);
const arg = (k: string) => {
  const i = argv.indexOf(k);
  return i >= 0 ? argv[i + 1] : undefined;
};
const runs = Number(arg('--runs') ?? 400);
const seed = Number(arg('--seed') ?? 1);
const ctx: Ctx = { content: CONTENT, rules: DEFAULT_RULES };
const strat = STRATEGIES.balanced as Strategy;

const fights: FightRecord[] = [];
const starters = CONTENT.starters.map((s) => s.id);
for (let i = 0; i < runs; i++) playRun(ctx, seed + i, starters[i % starters.length] as string, strat, fights);

const by = new Map<string, FightRecord[]>();
for (const f of fights) by.set(f.encounterId, [...(by.get(f.encounterId) ?? []), f]);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
const lines = ['| Encounter | Act | Tier | Fights | Loss | Turns | HP lost (% max) |', '|---|---|---|---|---|---|---|'];
for (const enc of CONTENT.encounters) {
  const fs = by.get(enc.id) ?? [];
  if (!fs.length) continue;
  const lost = fs.filter((f) => !f.won).length / fs.length;
  const turns = mean(fs.map((f) => f.turns));
  const hp = mean(fs.map((f) => (100 * (f.hpStart - f.hpEnd)) / f.maxHp));
  lines.push(`| ${enc.id} | ${enc.act} | ${enc.tier} | ${fs.length} | ${(100 * lost).toFixed(1)}% | ${turns.toFixed(1)} | ${hp.toFixed(1)}% |`);
}
console.log(lines.join('\n'));

const decksFile = arg('--decks');
if (decksFile) {
  const firsts: Record<string, { starterId: string; maxEnergy: number; deck: string[] }[]> = { 1: [], 2: [], 3: [] };
  let prev: FightRecord | null = null;
  for (const f of fights) {
    if (!prev || prev.seed !== f.seed || prev.act !== f.act) firsts[f.act]?.push({ starterId: f.starterId, maxEnergy: f.maxEnergy, deck: f.deck });
    prev = f;
  }
  writeFileSync(decksFile, JSON.stringify(firsts));
  console.log(`\nwrote decks: act1 ${firsts[1]?.length}, act2 ${firsts[2]?.length}, act3 ${firsts[3]?.length}`);
}
