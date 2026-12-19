/**
 * Candidate color rule sets for the color lab, with no side effects so pages
 * and tools can import them. See colorLab.ts for the CLI and the doc
 * "Lamplighter: how colors shape decks" for results.
 */
import { CONTENT } from '../content/index.js';
import type { Content, StarterDeck } from '../engine/content.js';
import { DEFAULT_RULES, type Ctx, type Rules } from '../engine/rules.js';
import type { ColorPlan } from './colorBots.js';

const BASIC: Record<string, [string, string]> = {
  dawn: ['dawn_glimmer', 'dawn_hearthglow'],
  noon: ['noon_sunstrike', 'noon_parry'],
  gloam: ['gloam_embercut', 'gloam_duskveil'],
  midnight: ['midnight_moonblade', 'midnight_nightcloak'],
  vigil: ['vigil_lanternswing', 'vigil_steady'],
};

/** One-Hour starters for 'lead' rule sets: 5 attacks, 5 Blocks. */
const MONO_STARTERS: StarterDeck[] = CONTENT.colors.map((c) => {
  const [a, b] = BASIC[c.id]!;
  return { id: `mono_${c.id}`, name: c.name, colors: [c.id], cards: [a, a, a, a, a, b, b, b, b, b] } as unknown as StarterDeck;
});
export const LAB_CONTENT: Content = { ...CONTENT, starters: [...CONTENT.starters, ...MONO_STARTERS] };

const PITY = { start: -0.05, step: 0.01, cap: 0.4 };

/**
 * The color rules that were live before rec3 was picked (2026-12-19). Every
 * rule set below applies its own rules on top of these, so ids keep their
 * meaning now that DEFAULT_RULES is rec3.
 */
export const PRE_REC3_RULES: Partial<Rules> = { offerMode: 'hours', slotGoldChance: 1, baseAttunement: 0, thirdHour: 'shopWild', rarePity: null };

export interface RuleSet {
  id: string;
  name: string;
  summary: string;
  rules: Partial<Rules>;
  /** 'pair' starts from the 10 pair decks, 'lead' from the 5 one-Hour decks. */
  start: 'pair' | 'lead';
  bots: ColorPlan[];
  /** Sim-only card pool change, to test a card nerf before making it. */
  without?: string[];
}

export const RULE_SETS: RuleSet[] = [
  {
    id: 'live',
    name: 'Before the pick (live until 2026-12-19)',
    summary: 'Pick a pair. Rewards: any playable card of your Hours. Shop: 4 of your Hours + 1 playable off-Hour card; an Hour with 2 Attunement joins.',
    rules: {},
    start: 'pair',
    bots: ['pair', 'mono', 'tri'],
  },
  {
    id: 'locked',
    name: 'Pair-locked',
    summary: 'Live, but no off-Hour shop card and no third Hour ever.',
    rules: { thirdHour: 'none' },
    start: 'pair',
    bots: ['pair', 'mono', 'tri'],
  },
  {
    id: 'paid',
    name: 'Paid third Hour',
    summary: 'Live, but the third Hour comes only from the shop Attune service (90 gold, +40 each use).',
    rules: { thirdHour: 'paid' },
    start: 'pair',
    bots: ['pair', 'mono', 'tri'],
  },
  {
    id: 'head1',
    name: 'Head start 1',
    summary: 'Live, plus 1 Attunement in each of your Hours from the start.',
    rules: { baseAttunement: 1 },
    start: 'pair',
    bots: ['pair', 'mono', 'tri'],
  },
  {
    id: 'head2',
    name: 'Head start 2',
    summary: 'Live, plus 2 Attunement in each of your Hours from the start.',
    rules: { baseAttunement: 2 },
    start: 'pair',
    bots: ['pair', 'mono', 'tri'],
  },
  {
    id: 'slots0',
    name: 'Hour slots, no head start',
    summary: 'Each reward: 1 card of each Hour + 1 flex (playable gold card, else third Hour or either Hour). Rare pity. Paid third Hour.',
    rules: { offerMode: 'slots', rarePity: PITY, thirdHour: 'paid' },
    start: 'pair',
    bots: ['pair', 'mono', 'tri'],
  },
  {
    id: 'slots',
    name: 'Hour slots + head start 1',
    summary: 'Hour slots, rare pity, paid third Hour, and 1 starting Attunement per Hour.',
    rules: { offerMode: 'slots', rarePity: PITY, thirdHour: 'paid', baseAttunement: 1 },
    start: 'pair',
    bots: ['pair', 'mono', 'tri'],
  },
  {
    id: 'slots2',
    name: 'Hour slots + head start 2',
    summary: 'Hour slots, rare pity, paid third Hour, and 2 starting Attunement per Hour.',
    rules: { offerMode: 'slots', rarePity: PITY, thirdHour: 'paid', baseAttunement: 2 },
    start: 'pair',
    bots: ['pair', 'mono', 'tri'],
  },
  {
    id: 'slots2L',
    name: 'Hour slots + head start 2, playable as shown',
    summary: 'As slots2, but every offer is playable at the Attunement shown on the screen, without counting its own pips.',
    rules: { offerMode: 'slots', rarePity: PITY, thirdHour: 'paid', baseAttunement: 2, offerCountsOwnPips: false },
    start: 'pair',
    bots: ['pair', 'mono', 'tri'],
  },
  {
    id: 'slotsG0',
    name: 'Hour slots + head start 1, no gold in flex',
    summary: 'As slots, but the flex slot never shows a gold card (third Hour, Chorus or either Hour instead).',
    rules: { offerMode: 'slots', rarePity: PITY, thirdHour: 'paid', baseAttunement: 1, slotGoldChance: 0 },
    start: 'pair',
    bots: ['pair', 'mono', 'tri'],
  },
  {
    id: 'slotsG25',
    name: 'Hour slots + head start 1, gold in flex 1 in 4',
    summary: 'As slots, but the flex slot shows a playable gold card only 1 time in 4.',
    rules: { offerMode: 'slots', rarePity: PITY, thirdHour: 'paid', baseAttunement: 1, slotGoldChance: 0.25 },
    start: 'pair',
    bots: ['pair', 'mono', 'tri'],
  },
  {
    id: 'rec',
    name: 'Hour slots, start at 2, playable as shown',
    summary: 'Pick a pair; each Hour starts at 2 Attunement. Each reward: 1 card of each Hour + 1 flex (gold card 1 time in 4 when playable, else third Hour, Chorus or either Hour). Every offer playable at the Attunement shown. Rare pity. Third Hour only from the shop Attune service.',
    rules: { offerMode: 'slots', rarePity: PITY, thirdHour: 'paid', baseAttunement: 2, offerCountsOwnPips: false, slotGoldChance: 0.25 },
    start: 'pair',
    bots: ['pair', 'mono', 'tri'],
  },
  {
    id: 'rec2',
    name: 'Hour slots, start at 2, gold 1 in 4',
    summary: 'As rec, but an offer may count its own pips (a card can read one higher than your Attunement and still be playable once taken).',
    rules: { offerMode: 'slots', rarePity: PITY, thirdHour: 'paid', baseAttunement: 2, slotGoldChance: 0.25 },
    start: 'pair',
    bots: ['pair', 'mono', 'tri'],
  },
  {
    id: 'rec3',
    name: 'Recommended: Hour slots, start at 2',
    summary: 'Recommended. Pick a pair; each Hour starts at 2. Each reward: 1 card of each Hour + 1 flex drawn from all cards of your Hours (gold cards get no priority), or a third Hour once you buy one. Rare pity. Third Hour only from the shop Attune service.',
    rules: { offerMode: 'slots', rarePity: PITY, thirdHour: 'paid', baseAttunement: 2, slotGoldChance: 0 },
    start: 'pair',
    bots: ['pair', 'mono', 'tri'],
  },
  {
    id: 'rec2noPT',
    name: 'rec2 without Perfect Timing',
    summary: 'rec2 with Perfect Timing taken out of the pool, as a stand-in for nerfing it.',
    rules: { offerMode: 'slots', rarePity: PITY, thirdHour: 'paid', baseAttunement: 2, slotGoldChance: 0.25 },
    start: 'pair',
    bots: ['pair', 'mono', 'tri'],
    without: ['gold_noon_midnight'],
  },
  {
    id: 'emergent',
    name: 'Emergent partner',
    summary: 'Pick one Hour. Rewards: 1 of your Hour + 2 of different other Hours until one reaches 2 Attunement and becomes your partner; then Hour slots. Head start 1, rare pity, paid third Hour.',
    rules: { offerMode: 'slots', rarePity: PITY, thirdHour: 'paid', baseAttunement: 1, startMode: 'lead' },
    start: 'lead',
    bots: ['open', 'mono', 'tri'],
  },
];

export function ctxFor(set: RuleSet): Ctx {
  const content = set.without?.length
    ? { ...LAB_CONTENT, cards: Object.fromEntries(Object.entries(LAB_CONTENT.cards).filter(([id]) => !set.without!.includes(id))) }
    : LAB_CONTENT;
  return { content, rules: { ...DEFAULT_RULES, ...PRE_REC3_RULES, ...set.rules } };
}
export function startersFor(set: RuleSet): string[] {
  return (set.start === 'lead' ? MONO_STARTERS : CONTENT.starters).map((s) => s.id);
}

