/**
 * Draft-only replays: walk the reward screens of many seeded runs without
 * playing the fights (every fight is won at no HP cost), and measure what each
 * screen offers. Fast enough for 10,000 runs per rule set, so it backs both
 * the regression test and the color lab.
 *
 * Identity, defined before measuring: at the end of act 1 (after the boss
 * reward), count the non-basic cards the run added, a gold card counting half
 * to each of its Hours and a colorless card to none.
 * - two-Hour: at least 4 colored cards, the top two Hours hold at least 80% of
 *   them, and the second Hour holds at least 2.
 * - mono: at least 4 colored cards and the top Hour holds 80% or more, with
 *   the second under 2.
 * - wide: at least 4 colored cards and the top two hold under 80%.
 * - unformed: fewer than 4 colored cards added.
 */
import { shortfall } from '../engine/attunement.js';
import { getCard, type Content } from '../engine/content.js';
import type { Ctx } from '../engine/rules.js';
import { attunementNow, startRun, stepRun, winCombatForSim, type RunAction, type RunState } from '../engine/run.js';

export type Identity = 'two' | 'mono' | 'wide' | 'unformed';

export interface ScreenRecord {
  index: number;
  act: number;
  node: string;
  hours: string[];
  attunement: Record<string, number>;
  offers: { id: string; locked: boolean; offHour: boolean }[];
  taken: string | null;
}

export interface OpeningRun {
  seed: number;
  starterId: string;
  screens: ScreenRecord[];
  identity: Identity | null;
  /** Hours of the run at the end of act 1. */
  act1Hours: string[];
  act1Added: Record<string, number>;
}

export function identityOf(run: RunState, ctx: Ctx): { identity: Identity; added: Record<string, number> } {
  const start = ctx.content.starters.find((s) => s.id === run.starterId)?.cards ?? [];
  const rest = [...run.deck];
  for (const id of start) {
    const i = rest.indexOf(id);
    if (i >= 0) rest.splice(i, 1);
  }
  const added: Record<string, number> = {};
  let total = 0;
  for (const id of rest) {
    const c = getCard(ctx.content, id);
    if (c.rarity === 'basic' || !c.colors.length) continue;
    for (const h of c.colors) added[h] = (added[h] ?? 0) + 1 / c.colors.length;
    total += 1;
  }
  const vals = Object.values(added).sort((a, b) => b - a);
  const top = vals[0] ?? 0;
  const second = vals[1] ?? 0;
  let identity: Identity;
  if (total < 4) identity = 'unformed';
  else if (top + second < 0.8 * total) identity = 'wide';
  else if (second >= 2) identity = 'two';
  else identity = 'mono';
  return { identity, added };
}

export interface ReplayOpts {
  ctx: Ctx;
  runs: number;
  seed?: number;
  starters?: string[];
  /** Stop after this many reward screens per run (default: whole run). */
  screens?: number;
  decide: (run: RunState, ctx: Ctx) => RunAction;
}

/** Replay reward screens of `runs` seeded runs, draft only. */
export function replayOpenings(o: ReplayOpts): OpeningRun[] {
  const { ctx } = o;
  const starters = o.starters ?? ctx.content.starters.map((s) => s.id);
  const out: OpeningRun[] = [];
  for (let i = 0; i < o.runs; i++) {
    const seed = (o.seed ?? 1) + i;
    const run = startRun(ctx, { seed, starterId: starters[i % starters.length] as string });
    const rec: OpeningRun = { seed, starterId: run.starterId, screens: [], identity: null, act1Hours: [], act1Added: {} };
    let guard = 0;
    while (run.phase !== 'won' && run.phase !== 'lost' && ++guard < 10000) {
      if (o.screens !== undefined && rec.screens.length >= o.screens) break;
      if (run.phase === 'combat') {
        winCombatForSim(run, ctx);
        continue;
      }
      const act = run.act;
      if (run.phase === 'reward') {
        const att = attunementNow(run, ctx);
        const scr: ScreenRecord = {
          index: rec.screens.length,
          act,
          node: run.nodes[run.nodeIndex] as string,
          hours: [...run.colors],
          attunement: Object.fromEntries(run.colors.map((h) => [h, att[h] ?? 0])),
          offers: run.rewardCards.map((id) => {
            const c = getCard(ctx.content, id);
            return { id, locked: shortfall(c, attunementNow(run, ctx, [...run.deck, id])) > 0, offHour: c.colors.some((x) => !run.colors.includes(x)) };
          }),
          taken: null,
        };
        const a = o.decide(run, ctx);
        if (a.type === 'pickCard') scr.taken = a.cardId;
        rec.screens.push(scr);
        stepRun(run, ctx, a);
      } else stepRun(run, ctx, o.decide(run, ctx));
      if (act === 1 && run.act === 2 && rec.identity === null) {
        const id = identityOf(run, ctx);
        rec.identity = id.identity;
        rec.act1Added = id.added;
        rec.act1Hours = [...run.colors];
      }
    }
    out.push(rec);
  }
  return out;
}

export interface ScreenStats {
  screens: number;
  offers: number;
  noPlayable: number;
  short: number;
  locked: number;
  offHour: number;
  /** Screens of a 2+ Hour run showing at least one card of each of its first two Hours. */
  bothHours: number;
  bothEligible: number;
  rares: number;
}

export function emptyStats(): ScreenStats {
  return { screens: 0, offers: 0, noPlayable: 0, short: 0, locked: 0, offHour: 0, bothHours: 0, bothEligible: 0, rares: 0 };
}

export function addScreen(st: ScreenStats, s: ScreenRecord, content: Content, offers = 3) {
  st.screens++;
  st.offers += s.offers.length;
  if (s.offers.length < offers) st.short++;
  if (!s.offers.some((x) => !x.locked)) st.noPlayable++;
  for (const x of s.offers) {
    if (x.locked) st.locked++;
    if (x.offHour) st.offHour++;
    if (getCard(content, x.id).rarity === 'rare') st.rares++;
  }
  if (s.hours.length >= 2) {
    st.bothEligible++;
    const [a, b] = s.hours;
    const has = (h: string) => s.offers.some((x) => getCard(content, x.id).colors.includes(h));
    if (has(a as string) && has(b as string)) st.bothHours++;
  }
}

/** One line per screen, for people to judge by eye. */
export function formatScreen(s: ScreenRecord, content: Content): string {
  const name = (h: string) => content.colors.find((c) => c.id === h)?.name ?? h;
  const att = s.hours.map((h) => `${name(h)} ${s.attunement[h] ?? 0}`).join(', ');
  const offers = s.offers
    .map((x) => {
      const c = getCard(content, x.id);
      const hours = c.colors.length ? c.colors.map(name).join('+') : 'Colorless';
      const req = Object.entries(c.req)
        .map(([h, v]) => `${name(h)} ${v}`)
        .join(', ');
      const tags = [hours, c.rarity === 'rare' ? 'rare' : '', req ? `needs ${req}` : '', x.locked ? 'LOCKED' : ''].filter(Boolean).join(', ');
      return `${c.name} (${tags})`;
    })
    .join(' | ');
  const took = s.taken ? getCard(content, s.taken).name : 'skip';
  return `${s.index + 1}. Act ${s.act} ${s.node} [${att}]: ${offers || '(no cards)'} → ${took}`;
}
