/**
 * Candidate color rule sets from the "Redesign how colors shape decks" thread.
 * Mirrors RULE_SETS in src/sim/colorLab.ts (that file runs its CLI on import,
 * so the browser cannot import it). Keep the two in step until RULE_SETS moves
 * to a side-effect-free module.
 */
import { CONTENT } from "../src/content/index.js";
import type { Content, StarterDeck } from "../src/engine/content.js";
import { DEFAULT_RULES, type Ctx, type Rules } from "../src/engine/rules.js";

const BASIC: Record<string, [string, string]> = {
  dawn: ["dawn_glimmer", "dawn_hearthglow"],
  noon: ["noon_sunstrike", "noon_parry"],
  gloam: ["gloam_embercut", "gloam_duskveil"],
  midnight: ["midnight_moonblade", "midnight_nightcloak"],
  vigil: ["vigil_lanternswing", "vigil_steady"],
};
export const MONO_STARTERS: StarterDeck[] = CONTENT.colors.map((c) => {
  const [a, b] = BASIC[c.id]!;
  return {
    id: `mono_${c.id}`,
    name: c.name,
    colors: [c.id],
    cards: [a, a, a, a, a, b, b, b, b, b],
  } as unknown as StarterDeck;
});
export const LAB_CONTENT: Content = {
  ...CONTENT,
  starters: [...CONTENT.starters, ...MONO_STARTERS],
};
const PITY = { start: -0.05, step: 0.01, cap: 0.4 };

export interface RuleSet {
  id: string;
  name: string;
  summary: string;
  rules: Partial<Rules>;
  start: "pair" | "lead";
}
export const RULE_SETS: RuleSet[] = [
  {
    id: "live",
    name: "Live today",
    summary:
      "Pick a pair. Rewards: any playable card of your Hours. Shop adds one playable off-Hour card; an Hour at 2 Attunement joins.",
    rules: {},
    start: "pair",
  },
  {
    id: "locked",
    name: "Pair-locked",
    summary: "Live, but no off-Hour shop card and no third Hour ever.",
    rules: { thirdHour: "none" },
    start: "pair",
  },
  {
    id: "paid",
    name: "Paid third Hour",
    summary:
      "Live, but a third Hour comes only from the shop’s Attune service (90 gold, +40 each use).",
    rules: { thirdHour: "paid" },
    start: "pair",
  },
  {
    id: "head1",
    name: "Head start 1",
    summary: "Live, plus 1 Attunement in each of your Hours from the start.",
    rules: { baseAttunement: 1 },
    start: "pair",
  },
  {
    id: "head2",
    name: "Head start 2",
    summary: "Live, plus 2 Attunement in each of your Hours from the start.",
    rules: { baseAttunement: 2 },
    start: "pair",
  },
  {
    id: "slots0",
    name: "Hour slots",
    summary:
      "Each reward: 1 card of each Hour + 1 flex. Rare pity. Paid third Hour.",
    rules: { offerMode: "slots", rarePity: PITY, thirdHour: "paid" },
    start: "pair",
  },
  {
    id: "slots",
    name: "Hour slots + head start 1",
    summary:
      "Hour slots, rare pity, paid third Hour, 1 starting Attunement per Hour.",
    rules: {
      offerMode: "slots",
      rarePity: PITY,
      thirdHour: "paid",
      baseAttunement: 1,
    },
    start: "pair",
  },
  {
    id: "slots2",
    name: "Hour slots + head start 2",
    summary:
      "Hour slots, rare pity, paid third Hour, 2 starting Attunement per Hour.",
    rules: {
      offerMode: "slots",
      rarePity: PITY,
      thirdHour: "paid",
      baseAttunement: 2,
    },
    start: "pair",
  },
  {
    id: "rec",
    name: "Slots, start at 2, playable as shown",
    summary:
      "Each Hour starts at 2. Each reward: 1 card of each Hour + 1 flex (gold 1 in 4). Every offer playable at the Attunement shown. Rare pity. Third Hour only from the shop.",
    rules: {
      offerMode: "slots",
      rarePity: PITY,
      thirdHour: "paid",
      baseAttunement: 2,
      offerCountsOwnPips: false,
      slotGoldChance: 0.25,
    },
    start: "pair",
  },
  {
    id: "emergent",
    name: "Emergent partner",
    summary:
      "Pick one Hour. Rewards show your Hour + 2 others until one reaches 2 Attunement and becomes your partner; then Hour slots.",
    rules: {
      offerMode: "slots",
      rarePity: PITY,
      thirdHour: "paid",
      baseAttunement: 1,
      startMode: "lead",
    },
    start: "lead",
  },
];
export const ctxFor = (set: RuleSet): Ctx => ({
  content: LAB_CONTENT,
  rules: { ...DEFAULT_RULES, ...set.rules },
});
export const startersFor = (set: RuleSet) =>
  (set.start === "lead" ? MONO_STARTERS : CONTENT.starters).map((s) => s.id);
