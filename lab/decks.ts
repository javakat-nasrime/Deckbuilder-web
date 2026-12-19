/** Sample decks built from the real card pool, drafted the way the live game offers rewards. */
import { CONTENT } from "../src/content/index.js";
import { shortfall, weightedPips } from "../src/engine/attunement.js";
import type { CardDef } from "../src/engine/types.js";
import type { Rng, Stage } from "./models.js";

export type DeckKind = "mono" | "pair" | "splash" | "three" | "five";
export const DECK_KINDS: { id: DeckKind; name: string }[] = [
  { id: "mono", name: "Mono" },
  { id: "pair", name: "Pair" },
  { id: "splash", name: "Pair + splash" },
  { id: "three", name: "Three Hours" },
  { id: "five", name: "Five Hours" },
];
export const HOURS = CONTENT.colors.map((c) => c.id);
export const STAGES: { id: Stage; name: string }[] = [
  { id: 1, name: "Act 1" },
  { id: 2, name: "Act 2" },
  { id: 3, name: "Act 3" },
];
const ADDED = { 1: 4, 2: 9, 3: 14 } as const;
const RARES = { 1: 0, 2: 1, 3: 3 } as const;
const BASIC: Record<string, [string, string]> = {
  dawn: ["dawn_glimmer", "dawn_hearthglow"],
  noon: ["noon_sunstrike", "noon_parry"],
  gloam: ["gloam_embercut", "gloam_duskveil"],
  midnight: ["midnight_moonblade", "midnight_nightcloak"],
  vigil: ["vigil_lanternswing", "vigil_steady"],
};
const card = (id: string) => CONTENT.cards[id] as CardDef;

/** The Hours a deck kind uses, starting from a chosen pair. */
export function hoursFor(kind: DeckKind, pair: [string, string]): string[] {
  const rest = HOURS.filter((h) => !pair.includes(h));
  if (kind === "mono") return [pair[0]];
  if (kind === "pair") return [...pair];
  if (kind === "five") return [...pair, ...rest];
  return [...pair, rest[0]!];
}

export function buildDeck(
  kind: DeckKind,
  pair: [string, string],
  stage: Stage,
  r: Rng,
  slack = 0,
): CardDef[] {
  const hours = hoursFor(kind, pair);
  let deck: CardDef[];
  if (kind === "mono") {
    const [a, b] = BASIC[pair[0]]!;
    deck = [...Array(5).fill(a), ...Array(5).fill(b)].map(card);
  } else {
    const st = CONTENT.starters.find((s) =>
      s.colors.every((c) => pair.includes(c)),
    )!;
    deck = st.cards.map(card);
  }
  const weights =
    kind === "mono"
      ? [1]
      : kind === "pair"
        ? [0.6, 0.4]
        : kind === "splash"
          ? [0.55, 0.35, 0.1]
          : hours.map(() => 1);
  const pool = Object.values(CONTENT.cards).filter(
    (c) => c.rarity !== "basic" && c.colors.length === 1,
  );
  let rares = RARES[stage];
  for (let i = 0; i < ADDED[stage]; i++) {
    let x = r() * weights.reduce((a, b) => a + b, 0);
    let h = hours[0]!;
    for (let j = 0; j < hours.length; j++)
      if ((x -= weights[j]!) < 0) {
        h = hours[j]!;
        break;
      }
    const splash = kind === "splash" && h === hours[2];
    const wantRare = !splash && rares > 0 && r() < 0.5;
    // Live reward rule: only cards playable once taken (slack 0). The old rule allowed 1 short.
    const ok = (c: CardDef) =>
      c.colors[0] === h &&
      (wantRare ? c.rarity === "rare" : c.rarity === "common") &&
      (!splash || (c.req[h] ?? 0) <= 1) &&
      shortfall(c, weightedPips([...deck, c])) <= slack;
    const cands = pool.filter(ok);
    if (!cands.length) continue;
    if (wantRare) rares--;
    deck.push(cands[Math.floor(r() * cands.length)]!);
  }
  return deck;
}

export function drawHand(deck: CardDef[], r: Rng, n = 5): CardDef[] {
  const idx = [...deck.keys()];
  for (let i = idx.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [idx[i], idx[j]] = [idx[j]!, idx[i]!];
  }
  return idx.slice(0, n).map((i) => deck[i]!);
}
