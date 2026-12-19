/**
 * Glue between the UI and the engine: the shared Ctx, saving and loading,
 * and pure helpers for applying actions without mutating React state.
 */
import { CONTENT } from '../content/index.js';
import { getCard } from '../engine/content.js';
import { CRYSTAL_RULES, DEFAULT_RULES, type Ctx } from '../engine/rules.js';
import { startRun, stepRun, type RunAction, type RunState } from '../engine/run.js';
import type { CardDef, ColorId, CombatState } from '../engine/types.js';

/**
 * Mana system: 'gate' (live) or 'wheel' (crystal prototype). Set from the menu
 * or with ?mana=wheel / ?mana=gate in the URL; kept in localStorage. A fight
 * already under way keeps the system it started with.
 */
export type ManaMode = 'gate' | 'wheel';
const MANA_KEY = 'lamplighter.mana';
function readMana(): ManaMode {
  try {
    const q = new URLSearchParams(location.search).get('mana');
    if (q === 'wheel' || q === 'gate') localStorage.setItem(MANA_KEY, q);
    return localStorage.getItem(MANA_KEY) === 'wheel' ? 'wheel' : 'gate';
  } catch {
    return 'gate';
  }
}
export const manaMode: ManaMode = typeof window === 'undefined' ? 'gate' : readMana();
export function setManaMode(m: ManaMode) {
  try {
    localStorage.setItem(MANA_KEY, m);
    const u = new URL(location.href);
    u.searchParams.delete('mana');
    location.replace(u.toString());
  } catch {
    /* storage blocked */
  }
}

export const ctx: Ctx = { content: CONTENT, rules: manaMode === 'wheel' ? CRYSTAL_RULES : DEFAULT_RULES };

export const card = (id: string): CardDef => getCard(CONTENT, id);

export const colorDef = (id: ColorId) => CONTENT.colors.find((c) => c.id === id);
export const colorHex = (id: ColorId | undefined): string => (id ? (colorDef(id)?.hex ?? '#cfd6ff') : '#cfd6ff');

const SAVE_KEY = 'lamplighter.run.v1';
const SAVE_VERSION = 1;

interface SaveFile {
  v: number;
  run: RunState;
}

export function loadRun(): RunState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const f = JSON.parse(raw) as SaveFile;
    if (f.v !== SAVE_VERSION) return null;
    // Saves from before the act map have no map to continue on.
    if (!f.run.map?.nodes?.length) return null;
    // Content can change between builds; drop saves that reference missing cards.
    for (const id of f.run.deck) getCard(CONTENT, id);
    if (f.run.phase === 'won' || f.run.phase === 'lost') return null;
    return f.run;
  } catch {
    return null;
  }
}

export function saveRun(run: RunState | null) {
  try {
    if (!run || run.phase === 'won' || run.phase === 'lost') localStorage.removeItem(SAVE_KEY);
    else localStorage.setItem(SAVE_KEY, JSON.stringify({ v: SAVE_VERSION, run } satisfies SaveFile));
  } catch {
    /* storage full or blocked: play on without saving */
  }
}

export function newRun(starterId: string, major?: string): RunState {
  const seed = (Math.random() * 2 ** 31) >>> 0;
  return startRun(ctx, { seed, starterId, major });
}

export interface StepResult {
  run: RunState;
  /** The combat as it ended, when this action finished a combat. */
  endedCombat: CombatState | null;
}

/** Apply a run action to a copy. */
export function applyRun(run: RunState, action: RunAction): StepResult {
  const next = structuredClone(run);
  const combat = next.combat;
  stepRun(next, ctx, action);
  const endedCombat = combat && combat.phase !== 'player' ? combat : null;
  return { run: next, endedCombat };
}

/** Sorted, de-duplicated deck listing for viewers. */
export function deckListing(deck: readonly string[]): { id: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const id of deck) counts.set(id, (counts.get(id) ?? 0) + 1);
  const order = (id: string) => {
    const c = card(id);
    const ci = c.colors.length ? CONTENT.colors.findIndex((x) => x.id === c.colors[0]) : 9;
    return ci * 1000 + (c.rarity === 'basic' ? 0 : c.rarity === 'common' ? 100 : 200) + c.cost;
  };
  return [...counts.entries()].map(([id, count]) => ({ id, count })).sort((a, b) => order(a.id) - order(b.id) || a.id.localeCompare(b.id));
}

/** Names the design doc gives each pair. */
export const PAIR_NAMES: Record<string, string> = {
  dawn_noon: 'Dawn Chorus',
  dawn_gloam: 'Compost',
  dawn_midnight: 'Night Garden',
  dawn_vigil: 'Shelter',
  noon_gloam: 'Burnout',
  noon_midnight: 'Perfect Timing',
  noon_vigil: 'Counterstrike',
  gloam_midnight: 'Omens',
  gloam_vigil: "Martyr's Watch",
  midnight_vigil: 'Stillness',
};

export const NODE_LABEL: Record<string, string> = {
  fight: 'Fight',
  elite: 'Dread',
  boss: 'Boss',
  shop: 'Peddler',
  rest: 'Hearth',
  event: 'Wayside',
  cache: 'Cache',
};

export const ACT_NAMES = ['The Drowned Fields', 'The Clockless City', 'The Gnomon'] as const;
