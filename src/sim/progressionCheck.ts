/**
 * Relics (keepsakes), uncommon tier and Kindle: what each adds, per pair.
 *
 *   npm run sim:progression -- [--runs N] [runs|keepsakes|screens]
 *
 * runs:      win rate / floor per variant (live, each system alone, all, crystal).
 * keepsakes: per-keepsake offers, picks and win rate when held (full rules).
 * screens:   real early-run screens from bot runs (first Dread reward, first
 *            Hearth, first cache, act 1 boss), printed and written to
 *            lab/data/progressionScreens.json for the walkthrough.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { CONTENT } from '../content/index.js';
import { getCard } from '../engine/content.js';
import { CRYSTAL_RULES, DEFAULT_RULES, PROGRESSION, type Ctx, type ProgressionRules, type Rules } from '../engine/rules.js';
import { ECONOMY, startRun, stepRun, takeKeepsake, type RunState } from '../engine/run.js';
import { KEEPSAKES, keepsakeDef } from '../engine/keepsakes.js';
import { chooseAction, TURN_LIMIT } from './combatBot.js';
import { chooseRunAction, STRATEGIES, type Strategy } from './draftBot.js';

const arg = (k: string, d: number) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? Number(process.argv[i + 1]) : d;
};
const mode = process.argv.find((a) => ['runs', 'keepsakes', 'screens', 'audit'].includes(a)) ?? 'runs';
const RUNS = arg('--runs', 40);
const HP = arg('--hp', 1);
const EF = arg('--ef', 1);
const EE = arg('--ee', 1);
const EB = arg('--eb', 1);
if (EF !== 1 || EE !== 1 || EB !== 1) PROGRESSION.enemyHp = { fight: EF, elite: EE, boss: EB };
const strat = STRATEGIES.balanced as Strategy;

const OFF: Partial<ProgressionRules> = { kindle: false, keepsakes: false, startGift: false, cacheKeepsake: false, shopKeepsake: false, eliteKindledCard: false, rarity3: false };
const only = (p: Partial<ProgressionRules>): ProgressionRules => ({ ...PROGRESSION, ...OFF, enemyHp: { fight: 1, elite: 1, boss: 1 }, ...p });

const BEFORE: Rules = { ...DEFAULT_RULES, progression: null };
export const VARIANTS: [string, Rules][] = [
  ['before', BEFORE],
  ['+uncommon', { ...BEFORE, progression: only({ rarity3: true }) }],
  ['+kindle', { ...BEFORE, progression: only({ kindle: true, eliteKindledCard: true }) }],
  ['+gift', { ...BEFORE, progression: only({ startGift: true }) }],
  ['+keepsakes', { ...BEFORE, progression: only({ keepsakes: true, startGift: true, cacheKeepsake: true, shopKeepsake: true }) }],
  ['all untuned', { ...BEFORE, progression: { ...PROGRESSION, enemyHp: { fight: 1, elite: 1, boss: 1 } } }],
  ['live', DEFAULT_RULES],
  ['crystal before', { ...CRYSTAL_RULES, progression: null }],
  ['crystal', CRYSTAL_RULES],
];

interface Outcome {
  run: RunState;
  screens: Screen[];
}
export interface Screen {
  kind: 'dread' | 'hearth' | 'cache' | 'boss' | 'shop';
  act: number;
  floor: number;
  hp: number;
  maxHp: number;
  deck: string[];
  cards?: string[];
  keepsakes?: string[];
  held?: string[];
  picked?: string | null;
  kindled?: string;
  choice?: string;
}

function play(ctx: Ctx, seed: number, starterId: string, record: boolean, grant?: string): Outcome {
  const run = startRun(ctx, { seed, starterId });
  if (grant) {
    const id = grant === 'third_light' ? `third_light:${CONTENT.colors.map((c) => c.id).find((h) => !run.colors.includes(h))}` : grant;
    takeKeepsake(run, ctx, id);
  }
  const screens: Screen[] = [];
  let guard = 0;
  let lastCache = '';
  while (run.phase !== 'won' && run.phase !== 'lost') {
    if (++guard > 200000) throw new Error('stuck');
    if (run.phase === 'combat' && run.combat) {
      const c = run.combat;
      if (c.turn > TURN_LIMIT) c.player.hp = 0;
      stepRun(run, ctx, { type: 'combat', action: c.turn > TURN_LIMIT ? { type: 'endTurn' } : chooseAction(c, ctx) });
      continue;
    }
    const a = chooseRunAction(run, ctx, strat);
    if (record) {
      const base = { act: run.act, floor: run.nodeIndex + 1, hp: run.hp, maxHp: run.maxHp, deck: [...run.deck], held: [...(run.keepsakes ?? [])] };
      const node = run.nodes[run.nodeIndex];
      if (run.phase === 'reward' && node === 'elite' && a.type === 'pickCard')
        screens.push({ kind: 'dread', ...base, cards: [...run.rewardCards], keepsakes: [...(run.keepsakeOffer ?? [])], picked: a.cardId });
      if (run.phase === 'keepsake' && a.type === 'pickKeepsake') {
        const last = screens[screens.length - 1];
        if (last && last.kind === 'dread' && !last.choice) last.choice = a.id ?? 'skip';
        if (node === 'boss') screens.push({ kind: 'boss', ...base, keepsakes: [...(run.keepsakeOffer ?? [])], choice: a.id ?? 'skip' });
      }
      if (run.phase === 'rest') {
        screens.push({ kind: 'hearth', ...base, choice: a.type, kindled: a.type === 'kindle' ? run.deck[a.deckIndex] : undefined });
      }
      if (run.phase === 'shop' && run.shopKeep && !screens.some((x) => x.kind === 'shop' && x.floor === base.floor && x.act === base.act))
        screens.push({ kind: 'shop', ...base, keepsakes: [run.shopKeep.id], choice: a.type === 'buyKeepsake' ? 'bought' : 'left' });
    }
    stepRun(run, ctx, a);
    if (record && run.found && run.found !== lastCache && run.nodes[run.nodeIndex] === 'cache') {
      lastCache = run.found;
      screens.push({ kind: 'cache', act: run.act, floor: run.nodeIndex + 1, hp: run.hp, maxHp: run.maxHp, deck: [...run.deck], keepsakes: [run.found] });
    }
  }
  return { run, screens };
}

function pct(x: number) {
  return `${(100 * x).toFixed(0).padStart(3)}%`;
}

if (HP !== 1) {
  // Enemy HP multiplier for retune tests: scales every act, bosses included via a wrapper below.
  for (const a of ECONOMY.actScaling) a.hp *= HP;
}

const onlyIdx = process.argv.indexOf('--only');
if (onlyIdx > 0) {
  const keep = (process.argv[onlyIdx + 1] ?? '').split(',');
  for (let i = VARIANTS.length - 1; i >= 0; i--) if (!keep.includes(VARIANTS[i]![0])) VARIANTS.splice(i, 1);
}

if (mode === 'runs') {
  const rows: string[] = [];
  const tot = VARIANTS.map(() => ({ won: 0, floor: 0, keeps: 0, kindles: 0, deck: 0, pairs: [] as number[] }));
  for (const st of CONTENT.starters) {
    const row = [st.id.padEnd(15)];
    VARIANTS.forEach(([, rules], vi) => {
      const ctx: Ctx = { content: CONTENT, rules };
      let won = 0;
      for (let i = 0; i < RUNS; i++) {
        const { run } = play(ctx, 7000 + i, st.id, false);
        won += run.phase === 'won' ? 1 : 0;
        const t = tot[vi]!;
        t.floor += (run.act - 1) * 15 + run.nodeIndex + (run.phase === 'won' ? 1 : 0);
        t.keeps += run.keepsakes?.length ?? 0;
        t.kindles += run.deck.filter((d) => d.endsWith('+')).length;
        t.deck += run.deck.length;
      }
      tot[vi]!.won += won;
      tot[vi]!.pairs.push(won / RUNS);
      row.push(pct(won / RUNS).padStart(VARIANTS[vi]![0].length));
    });
    rows.push(row.join('  '));
  }
  console.log(''.padEnd(15) + '  ' + VARIANTS.map((v) => v[0]).join('  '));
  console.log(rows.join('\n'));
  const n = RUNS * CONTENT.starters.length;
  console.log('');
  VARIANTS.forEach(([name], vi) => {
    const t = tot[vi]!;
    const sorted = [...t.pairs].sort((a, b) => a - b);
    const med = (sorted[4]! + sorted[5]!) / 2;
    console.log(
      `${name.padEnd(12)} win ${pct(t.won / n)}  floor ${(t.floor / n).toFixed(1)}  best/median ${(Math.max(...t.pairs) / med).toFixed(2)}  worst ${pct(sorted[0]!)}  keepsakes ${(t.keeps / n).toFixed(1)}  kindled ${(t.kindles / n).toFixed(1)}  deck ${(t.deck / n).toFixed(1)}`,
    );
  });
}

if (mode === 'keepsakes') {
  const ctx: Ctx = { content: CONTENT, rules: { ...DEFAULT_RULES, progression: PROGRESSION } };
  const stat: Record<string, { offered: number; picked: number; heldRuns: number; heldWins: number }> = {};
  let runs = 0;
  let wins = 0;
  for (const st of CONTENT.starters)
    for (let i = 0; i < RUNS; i++) {
      const { run, screens } = play(ctx, 9000 + i, st.id, true);
      runs++;
      const won = run.phase === 'won';
      wins += won ? 1 : 0;
      for (const sc of screens)
        for (const k of sc.keepsakes ?? []) {
          const id = k.split(':')[0]!;
          (stat[id] ??= { offered: 0, picked: 0, heldRuns: 0, heldWins: 0 }).offered++;
        }
      for (const k of run.keepsakes ?? []) {
        const id = k.split(':')[0]!;
        const s = (stat[id] ??= { offered: 0, picked: 0, heldRuns: 0, heldWins: 0 });
        s.heldRuns++;
        s.heldWins += won ? 1 : 0;
      }
    }
  console.log(`full rules, ${runs} runs, win ${pct(wins / runs)}`);
  console.log('keepsake'.padEnd(16), 'rarity'.padEnd(9), 'hour'.padEnd(9), 'offered', 'held', 'win when held');
  for (const [id, s] of Object.entries(stat).sort((a, b) => b[1].heldRuns - a[1].heldRuns)) {
    const k = keepsakeDef(id);
    console.log(id.padEnd(16), k.rarity.padEnd(9), (k.hour ?? '-').padEnd(9), String(s.offered).padStart(7), String(s.heldRuns).padStart(4), s.heldRuns ? pct(s.heldWins / s.heldRuns) : '   -');
  }
}

if (mode === 'screens') {
  const ctx: Ctx = { content: CONTENT, rules: { ...DEFAULT_RULES, progression: PROGRESSION } };
  const out: { seed: number; starter: string; won: boolean; screens: Screen[] }[] = [];
  const name = (id: string) => getCard(CONTENT, id).name;
  const kname = (id: string) => keepsakeDef(id).name + (id.includes(':') ? ` (${id.split(':')[1]})` : '');
  for (let i = 0; i < RUNS; i++) {
    const st = CONTENT.starters[i % CONTENT.starters.length]!;
    const seed = 500 + i;
    const { run, screens } = play(ctx, seed, st.id, true);
    // Early run only: act 1 plus the act 1 boss.
    const early = screens.filter((x) => x.act === 1);
    out.push({ seed, starter: st.id, won: run.phase === 'won', screens: early });
    console.log(`\n# ${st.id} seed ${seed} (${run.phase})`);
    for (const x of early) {
      const head = `  A${x.act} F${String(x.floor).padStart(2)} ${x.kind.padEnd(6)} HP ${x.hp}/${x.maxHp}`;
      if (x.kind === 'dread') console.log(`${head}  cards: ${x.cards!.map(name).join(' | ')}  -> ${x.picked ? name(x.picked) : 'skip'};  keepsakes: ${x.keepsakes!.map(kname).join(' | ')} -> ${x.choice ? (x.choice === 'skip' ? 'skip' : kname(x.choice)) : '?'}`);
      else if (x.kind === 'hearth') console.log(`${head}  ${x.choice === 'kindle' ? `Kindle ${name(x.kindled!)}` : 'Rest'}`);
      else if (x.kind === 'boss') console.log(`${head}  boss keepsakes: ${x.keepsakes!.map(kname).join(' | ')} -> ${kname(x.choice!)}`);
      else console.log(`${head}  ${x.keepsakes!.map(kname).join(' | ')}${x.choice ? ` (${x.choice})` : ''}`);
    }
  }
  mkdirSync('lab/data', { recursive: true });
  writeFileSync('lab/data/progressionScreens.json', JSON.stringify(out));
  console.log('\nwrote lab/data/progressionScreens.json');
}

if (mode === 'audit') {
  // Each keepsake held from floor 1, nothing else from the new systems: win-rate change vs none.
  const rules: Rules = { ...DEFAULT_RULES, progression: only({ keepsakes: true, eliteKeepsakeChoices: 0, bossKeepsakeChoices: 0 }) };
  const ctx: Ctx = { content: CONTENT, rules };
  const rate = (grant?: string, hour?: string) => {
    let won = 0;
    let n = 0;
    for (const st of CONTENT.starters.filter((x) => !hour || x.colors.includes(hour)))
      for (let i = 0; i < RUNS; i++) {
        won += play(ctx, 7000 + i, st.id, false, grant).run.phase === 'won' ? 1 : 0;
        n++;
      }
    return won / n;
  };
  const base = rate();
  const hourBase: Record<string, number> = {};
  for (const c of CONTENT.colors) hourBase[c.id] = rate(undefined, c.id);
  console.log(`baseline (no keepsake) ${pct(base)}, ${RUNS} runs per pair, paired seeds; Hour keepsakes only on pairs with that Hour`);
  const rows: [string, number][] = [];
  const ki = process.argv.indexOf('--keeps');
  const pickKeeps = ki > 0 ? (process.argv[ki + 1] ?? '').split(',') : null;
  for (const k of KEEPSAKES) {
    if (pickKeeps && !pickKeeps.includes(k.id)) continue;
    if (k.id === 'crowned_hour') continue; // needs a gift; measured with gifts in 'runs'
    rows.push([k.id, k.hour ? rate(k.id, k.hour) - hourBase[k.hour]! : rate(k.id) - base]);
  }
  rows.sort((a, b) => b[1] - a[1]);
  for (const [id, d] of rows) {
    const k = keepsakeDef(id);
    console.log(id.padEnd(16), k.rarity.padEnd(9), (k.hour ?? '-').padEnd(9), `${d >= 0 ? '+' : ''}${(100 * d).toFixed(1)}`);
  }
}
