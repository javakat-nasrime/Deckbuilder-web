/** Plays whole runs headlessly and aggregates balance metrics. */
import { meetsGate } from '../engine/attunement.js';
import { getCard } from '../engine/content.js';
import type { Ctx } from '../engine/rules.js';
import type { CombatStats } from '../engine/types.js';
import { attunementNow, startRun, stepRun, type RunState } from '../engine/run.js';
import { chooseAction, TURN_LIMIT } from './combatBot.js';
import { chooseRunAction, type Strategy } from './draftBot.js';

export interface RunResult {
  seed: number;
  starterId: string;
  strategy: string;
  won: boolean;
  /** Nodes cleared across all acts (0-45). */
  floor: number;
  act: number;
  deckSize: number;
  /** Cards in the final deck that are gated under the final Attunement. */
  gatedInDeck: number;
  /** Attunement in the run's two starting colors at the end. */
  attunement: [number, number];
  combatsWon: number;
  turns: number;
  handCardTurns: number;
  gatedCardTurns: number;
  turnsWithGated: number;
  channels: number;
  chargeSpent: number;
  cardsAdded: number;
  cardsRemoved: number;
}

/** One fight inside a simulated run, for enemy tuning and act-level card audits. */
export interface FightRecord {
  seed: number;
  starterId: string;
  encounterId: string;
  act: number;
  tier: string;
  hpStart: number;
  hpEnd: number;
  maxHp: number;
  maxEnergy: number;
  turns: number;
  won: boolean;
  deck: string[];
  stats?: CombatStats;
}

export function playRun(ctx: Ctx, seed: number, starterId: string, strat: Strategy, fights?: FightRecord[], major?: string): RunResult {
  const run = startRun(ctx, { seed, starterId, major });
  let guard = 0;
  let current: FightRecord | null = null;
  let currentCombat: unknown = null;
  while (run.phase !== 'won' && run.phase !== 'lost') {
    if (++guard > 200000) throw new Error(`run ${seed} did not finish`);
    if (run.phase === 'combat' && run.combat) {
      const combat = run.combat;
      if (fights && combat !== currentCombat && run.encounter) {
        currentCombat = combat;
        current = {
          seed,
          starterId,
          encounterId: run.encounter.id,
          act: run.act,
          tier: run.encounter.tier,
          hpStart: combat.player.hp,
          hpEnd: 0,
          maxHp: run.maxHp,
          maxEnergy: run.maxEnergy,
          turns: 0,
          won: false,
          deck: [...run.deck],
        };
      }
      if (combat.turn > TURN_LIMIT) combat.player.hp = 0;
      stepRun(run, ctx, { type: 'combat', action: combat.turn > TURN_LIMIT ? { type: 'endTurn' } : chooseAction(combat, ctx) });
      if (fights && current && combat.phase !== 'player') {
        current.hpEnd = Math.max(0, combat.player.hp);
        current.turns = combat.turn;
        current.won = combat.phase === 'won';
        current.stats = combat.stats;
        fights.push(current);
        current = null;
      }
    } else {
      stepRun(run, ctx, chooseRunAction(run, ctx, strat));
    }
  }
  return summarize(run, ctx, strat);
}

function summarize(run: RunState, ctx: Ctx, strat: Strategy): RunResult {
  const att = attunementNow(run, ctx);
  const cs = run.stats.combat;
  const floor = (run.act - 1) * 15 + run.nodeIndex + (run.phase === 'won' ? 1 : 0);
  return {
    seed: run.seed,
    starterId: run.starterId,
    strategy: strat.name,
    won: run.phase === 'won',
    floor,
    act: run.act,
    deckSize: run.deck.length,
    gatedInDeck: run.deck.filter((id) => !meetsGate(getCard(ctx.content, id), att)).length,
    attunement: [att[run.colors[0] as string] ?? 0, att[run.colors[1] as string] ?? 0],
    combatsWon: run.stats.combatsWon,
    turns: cs.turns,
    handCardTurns: cs.handCardTurns,
    gatedCardTurns: cs.gatedCardTurns,
    turnsWithGated: cs.turnsWithGated,
    channels: cs.channels,
    chargeSpent: cs.chargeSpent,
    cardsAdded: run.stats.cardsAdded,
    cardsRemoved: run.stats.cardsRemoved,
  };
}

export interface Summary {
  label: string;
  runs: number;
  winRate: number;
  avgFloor: number;
  avgDeck: number;
  /** Share of cards in hand at turn start that were gated. */
  gatedCardRate: number;
  /** Share of turns that started with at least one gated card. */
  gatedTurnRate: number;
  avgGatedInDeck: number;
  channelsPerCombat: number;
  chargePerCombat: number;
  avgMainAttunement: number;
  avgRemoved: number;
}

export function summarizeResults(label: string, rs: RunResult[]): Summary {
  const n = rs.length || 1;
  const sum = (f: (r: RunResult) => number) => rs.reduce((a, r) => a + f(r), 0);
  const combats = sum((r) => r.combatsWon + (r.won ? 0 : 1)) || 1;
  return {
    label,
    runs: rs.length,
    winRate: sum((r) => (r.won ? 1 : 0)) / n,
    avgFloor: sum((r) => r.floor) / n,
    avgDeck: sum((r) => r.deckSize) / n,
    gatedCardRate: sum((r) => r.gatedCardTurns) / (sum((r) => r.handCardTurns) || 1),
    gatedTurnRate: sum((r) => r.turnsWithGated) / (sum((r) => r.turns) || 1),
    avgGatedInDeck: sum((r) => r.gatedInDeck) / n,
    channelsPerCombat: sum((r) => r.channels) / combats,
    chargePerCombat: sum((r) => r.chargeSpent) / combats,
    avgMainAttunement: sum((r) => Math.max(...r.attunement)) / n,
    avgRemoved: sum((r) => r.cardsRemoved) / n,
  };
}
