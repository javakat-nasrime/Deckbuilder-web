/**
 * Card audit: how much HP does adding 2 copies of a card to a starter deck save
 * per fight, compared with adding 2 copies of the color's basic attack?
 * Gates are ignored (Attunement maxed) so this measures raw power for cost.
 *
 *   npm run audit -- [--seeds N] [--shard i/n] [--out FILE]
 *
 * Fights: every act 1 encounter, SEEDS times, for each pair containing the
 * card's color. Output is JSON rows; `npm run audit:values` merges shard files
 * into src/sim/cardValues.ts, which the draft bot uses to pick cards.
 */
import { writeFileSync } from 'node:fs';
import { CONTENT } from '../content/index.js';
import { DEFAULT_RULES, type Ctx } from '../engine/rules.js';
import { createCombat, step } from '../engine/combat.js';
import { chooseAction, TURN_LIMIT } from './combatBot.js';

const ctx: Ctx = { content: CONTENT, rules: DEFAULT_RULES };
const argv = process.argv.slice(2);
const arg = (k: string) => {
  const i = argv.indexOf(k);
  return i >= 0 ? argv[i + 1] : undefined;
};
const SEEDS = Number(arg('--seeds') ?? 60);
const [shardI, shardN] = (arg('--shard') ?? '0/1').split('/').map(Number) as [number, number];
const BASIC: Record<string, string> = { dawn: 'dawn_glimmer', noon: 'noon_sunstrike', gloam: 'gloam_embercut', midnight: 'midnight_moonblade', vigil: 'vigil_lanternswing' };
const att = Object.fromEntries(CONTENT.colors.map((c) => [c.id, 99]));
const battery: { enemies: string[]; hpMult: number; str: number; tag: string }[] = [];
for (const e of CONTENT.encounters.filter((x) => x.act === 1)) {
  if (e.tier === 'normal') battery.push({ enemies: e.enemies, hpMult: 1, str: 0, tag: 'n' });
  if (e.tier === 'elite') battery.push({ enemies: e.enemies, hpMult: 1, str: 0, tag: 'e' });
  if (e.tier === 'boss') battery.push({ enemies: e.enemies, hpMult: 1, str: 0, tag: 'b' });
}

function fight(deck: string[], b: (typeof battery)[number], seed: number) {
  const s = createCombat(ctx, { deck, hp: 80, maxHp: 80, maxEnergy: 3, attunement: att, enemies: b.enemies, seed, enemyHpMult: b.hpMult, enemyStrength: b.str });
  while (s.phase === 'player' || s.pending) {
    if (s.turn > TURN_LIMIT) return { lost: 80, turns: s.turn, win: false };
    step(s, ctx, chooseAction(s, ctx));
  }
  return { lost: s.phase === 'won' ? 80 - s.player.hp : 80, turns: s.turn, win: s.phase === 'won' };
}

function score(deck: string[]) {
  const acc = { n: 0, e: 0, b: 0, nN: 0, eN: 0, bN: 0, turnsN: 0, turnsB: 0, bossWins: 0 };
  battery.forEach((b, bi) => {
    for (let i = 0; i < SEEDS; i++) {
      const r = fight(deck, b, 7919 * bi + i * 104729 + 1);
      const t = b.tag as 'n' | 'e' | 'b';
      acc[t] += r.lost;
      acc[`${t}N` as 'nN'] += 1;
      if (t === 'n') acc.turnsN += r.turns;
      if (t === 'b') { acc.turnsB += r.turns; if (r.win) acc.bossWins++; }
    }
  });
  return { normal: acc.n / acc.nN, elite: acc.e / acc.eN, boss: acc.b / acc.bN, turnsN: acc.turnsN / acc.nN, turnsB: acc.turnsB / acc.bN, bossWin: acc.bossWins / acc.bN };
}

const starters = CONTENT.starters;
const controlCache = new Map<string, ReturnType<typeof score>>();
function control(starterId: string, color: string) {
  const k = `${starterId}:${color}`;
  if (!controlCache.has(k)) {
    const st = starters.find((s) => s.id === starterId)!;
    controlCache.set(k, score([...st.cards, BASIC[color]!, BASIC[color]!]));
  }
  return controlCache.get(k)!;
}

const out: unknown[] = [];
const audited = Object.values(CONTENT.cards).filter((c) => c.rarity !== 'basic' || c.id.startsWith('sig_'));
for (const [i, card] of audited.entries()) {
  if (i % shardN !== shardI) continue;
  const pairs = card.colors.length === 2 ? starters.filter((s) => card.colors.every((c) => s.colors.includes(c)))
    : card.colors.length === 1 ? starters.filter((s) => s.colors.includes(card.colors[0]!)) : starters;
  let dN = 0, dE = 0, dB = 0, tN = 0, bw = 0;
  for (const st of pairs) {
    const color = card.colors[0] ?? st.colors[0]!;
    const base = control(st.id, color);
    const r = score([...st.cards, card.id, card.id]);
    dN += base.normal - r.normal; dE += base.elite - r.elite; dB += base.boss - r.boss; tN += r.turnsN - base.turnsN; bw += r.bossWin - base.bossWin;
  }
  const k = pairs.length;
  const row = { id: card.id, name: card.name, colors: card.colors.join('+') || 'colorless', rarity: card.rarity, cost: card.cost, rating: card.rating, savedNormal: dN / k, savedElite: dE / k, savedBoss: dB / k, dTurnsNormal: tN / k, dBossWin: bw / k };
  out.push(row);
  process.stderr.write(`${card.id} ${(dN / k).toFixed(1)} ${(dE / k).toFixed(1)} ${(dB / k).toFixed(1)}\n`);
}
const json = JSON.stringify({ seeds: SEEDS, battery: battery.map((b) => b.enemies.join('+')), controls: Object.fromEntries(controlCache), rows: out }, null, 1);
const file = arg('--out');
if (file) writeFileSync(file, json + '\n');
else console.log(json);
