import { useState } from "react";
import { MODELS } from "./models.js";

interface Crit {
  id: string;
  name: string;
  /** Score 1-5 per model id, and why. */
  s: Record<string, [number, string]>;
  /** Where to see it: 'hand' or 'numbers'. */
  see: "hand" | "numbers" | "run";
}
export const CRITERIA: Crit[] = [
  {
    id: "dead",
    name: "Few dead cards in a fight",
    see: "numbers",
    s: {
      live: [
        4,
        "Gate met = card live. Offers are filtered so a taken card is playable.",
      ],
      surge: [4, "Low once Shrines deliver; Surge-hungry cards can still sit."],
      wheel: [
        3,
        "No draw luck, but double pips outside the main Hour never fit the wheel.",
      ],
      lands: [1, "Wrong or missing sources strand cards most often."],
      dice: [2, "A bad roll strands cards; one reroll helps a little."],
    },
  },
  {
    id: "run",
    name: "No run ruined by luck",
    see: "run",
    s: {
      live: [
        3,
        "Depends on reward rules: the first-reward lockout came from here.",
      ],
      surge: [
        2,
        "Random Shrines leave 61% of pair runs without a useful one in act 1.",
      ],
      wheel: [
        4,
        "Safe if re-slotting is free; node-gated re-slots copy Surge’s problem.",
      ],
      lands: [4, "You draft your own sources; no map luck."],
      dice: [5, "Nothing run-level to miss."],
    },
  },
  {
    id: "turn",
    name: "Color matters every turn",
    see: "hand",
    s: {
      live: [3, "Charge riders make same-Hour cards compete for bonuses."],
      surge: [2, "Only Surge sequencing; otherwise a permission."],
      wheel: [
        5,
        "Every pip is spent; two Vigil cards fight over Vigil crystals.",
      ],
      lands: [5, "Classic colored spending."],
      dice: [4, "Spent, with a new puzzle each turn."],
    },
  },
  {
    id: "splash",
    name: "Cheap to splash a third Hour",
    see: "hand",
    s: {
      live: [3, "Light cards need 1-2 pips; the deck must carry them."],
      surge: [4, "One Shrine point plus Surge."],
      wheel: [2, "A crystal every turn of the run."],
      lands: [2, "Source slots and consistency."],
      dice: [3, "Cheap but unreliable."],
    },
  },
  {
    id: "five",
    name: "Five Hours workable",
    see: "numbers",
    s: {
      live: [3, "Light cards and Chorus work; heavy cards don’t."],
      surge: [3, "Spread points thin; medium cards need Surge."],
      wheel: [1, "3-4 crystals cannot carry five Hours."],
      lands: [1, "Stranding near its worst."],
      dice: [2, "Each Hour shows up rarely."],
    },
  },
  {
    id: "read",
    name: "Easy to read at a glance",
    see: "hand",
    s: {
      live: [3, "Cost, gate and Charge: three things per card."],
      surge: [2, "Gate plus a per-turn Surge count."],
      wheel: [4, "Pips on cards, crystals on screen."],
      lands: [4, "Familiar to card players."],
      dice: [3, "Pips plus a rolled pool."],
    },
  },
];

const WHEEL2: Record<string, [number, string]> = {
  dead: [4, "Never dead: an off-color card just costs more."],
  run: [4, "Same as the wheel."],
  turn: [4, "Pips are spent; the fallback softens the fight over crystals."],
  splash: [3, "A splash card costs 1 extra per missing pip."],
  five: [3, "Workable at a price: off-color pips cost double."],
  read: [3, "Pips, crystals, and an extra-cost rule."],
};
for (const c of CRITERIA) c.s.wheel2 = WHEEL2[c.id]!;

const SHORT: Record<string, string> = {
  wheel2: "Wheel+",
  live: "Live",
  surge: "Surge",
  wheel: "Wheel",
  lands: "Lands",
  dice: "Dice",
};

export function TradeoffLab({
  go,
}: {
  go: (tab: "hand" | "numbers" | "run", model?: string) => void;
}) {
  const [cell, setCell] = useState<[string, string]>(["dead", "live"]);
  const cr = CRITERIA.find((c) => c.id === cell[0])!;
  const m = MODELS.find((x) => x.id === cell[1])!;
  const total = (id: string) => CRITERIA.reduce((a, c) => a + c.s[id]![0], 0);
  return (
    <section className="lab lab-trade">
      <p className="rule">
        Tap any square for the reason and a live demo. Higher is better for the
        player. Scores are design judgment; the demos and numbers back them.
      </p>
      <div className="matrix scroll">
        <div
          className="mx"
          style={{
            gridTemplateColumns: `minmax(6.5em,1.6fr) repeat(${MODELS.length}, minmax(2.6em,1fr))`,
          }}
        >
          <span />
          {MODELS.map((x) => (
            <span key={x.id} className={`mx-h ${x.id === cell[1] ? "on" : ""}`}>
              {SHORT[x.id] ?? x.name}
            </span>
          ))}
          {CRITERIA.map((c) => (
            <Row key={c.id} c={c} cell={cell} setCell={setCell} />
          ))}
          <span className="mx-c total">Total</span>
          {MODELS.map((x) => (
            <span key={x.id} className="mx-t">
              {total(x.id)}
            </span>
          ))}
        </div>
      </div>
      <div className="explain">
        <h3>
          {m.name}: {cr.name.toLowerCase()}
        </h3>
        <p className="score">
          {"■".repeat(cr.s[m.id]![0])}
          {"□".repeat(5 - cr.s[m.id]![0])}
        </p>
        <p>{cr.s[m.id]![1]}</p>
        <button className="btn primary" onClick={() => go(cr.see, m.id)}>
          {cr.see === "hand"
            ? "Show it in a hand"
            : cr.see === "run"
              ? "Show it over a run"
              : "Show the numbers"}
        </button>
      </div>
    </section>
  );
}

function Row({
  c,
  cell,
  setCell,
}: {
  c: Crit;
  cell: [string, string];
  setCell: (x: [string, string]) => void;
}) {
  return (
    <>
      <span className="mx-c">{c.name}</span>
      {MODELS.map((x) => {
        const [v] = c.s[x.id]!;
        const on = cell[0] === c.id && cell[1] === x.id;
        return (
          <button
            key={x.id}
            className={`mx-v v${v} ${on ? "on" : ""}`}
            onClick={() => setCell([c.id, x.id])}
            aria-label={`${x.name}, ${c.name}: ${v} of 5`}
          >
            {v}
          </button>
        );
      })}
    </>
  );
}
