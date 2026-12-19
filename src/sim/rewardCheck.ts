/**
 * What a player sees on the first reward screens of a run: for each of the
 * first N card rewards, the share of offered cards that would be locked after
 * taking them and the share outside the run's two Hours.
 *
 *   npm run sim:rewards -- [--runs N] [--screens N]
 */
import { shortfall } from '../engine/attunement.js';
import { getCard } from '../engine/content.js';
import { CONTENT } from '../content/index.js';
import { DEFAULT_RULES, type Ctx } from '../engine/rules.js';
import { attunementNow, startRun, stepRun } from '../engine/run.js';
import { chooseAction } from './combatBot.js';
import { chooseRunAction, STRATEGIES, type Strategy } from './draftBot.js';

const argv = process.argv.slice(2);
const arg = (k: string) => {
  const i = argv.indexOf(k);
  return i >= 0 ? argv[i + 1] : undefined;
};
const runs = Number(arg('--runs') ?? 500);
const screens = Number(arg('--screens') ?? 5);
const ctx: Ctx = { content: CONTENT, rules: DEFAULT_RULES };
const strat = STRATEGIES.balanced as Strategy;

const stats = Array.from({ length: screens }, () => ({ screens: 0, offers: 0, locked: 0, offColor: 0, noPlayable: 0 }));
for (let i = 0; i < runs; i++) {
  const run = startRun(ctx, { seed: 1 + i, starterId: CONTENT.starters[i % CONTENT.starters.length]!.id });
  let seen = 0;
  let guard = 0;
  while (run.phase !== 'won' && run.phase !== 'lost' && seen < screens && ++guard < 100000) {
    if (run.phase === 'reward' && run.rewardCards.length) {
      const st = stats[seen]!;
      st.screens++;
      let playable = 0;
      for (const id of run.rewardCards) {
        const c = getCard(ctx.content, id);
        st.offers++;
        const locked = shortfall(c, attunementNow(run, ctx, [...run.deck, id])) > 0;
        if (locked) st.locked++;
        else playable++;
        if (c.colors.some((x) => !run.colors.includes(x))) st.offColor++;
      }
      if (!playable) st.noPlayable++;
      seen++;
    }
    if (run.phase === 'combat' && run.combat) stepRun(run, ctx, { type: 'combat', action: chooseAction(run.combat, ctx) });
    else stepRun(run, ctx, chooseRunAction(run, ctx, strat));
  }
}
const pct = (a: number, b: number) => `${((100 * a) / (b || 1)).toFixed(0)}%`;
console.log('| Reward screen | Offered cards locked after taking | Offered cards outside your Hours | Screens with no playable card |');
console.log('|---|---|---|---|');
stats.forEach((s, i) => console.log(`| ${i + 1} | ${pct(s.locked, s.offers)} | ${pct(s.offColor, s.offers)} | ${pct(s.noPlayable, s.screens)} |`));
