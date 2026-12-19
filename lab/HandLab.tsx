import { useMemo, useState } from "react";
import type { CardDef } from "../src/engine/types.js";
import { CardView } from "../src/ui/components/Card.js";
import {
  buildDeck,
  DECK_KINDS,
  drawHand,
  hoursFor,
  STAGES,
  type DeckKind,
} from "./decks.js";
import { MODELS, rng, solve, type Stage, type TurnState } from "./models.js";
import { Bar, Chips, Glyph, hex, hname, Mana, PairName, pairs } from "./ui.js";

export interface HandCfg {
  kind: DeckKind;
  pair: number;
  stage: Stage;
  seed: number;
  model: string;
  /** 1 = old reward rule (offers could be 1 Attunement short). */
  slack?: number;
}

export function HandLab({
  cfg,
  set,
}: {
  cfg: HandCfg;
  set: (c: HandCfg) => void;
}) {
  const pair = pairs[cfg.pair]!;
  const deck = useMemo(
    () => buildDeck(cfg.kind, pair, cfg.stage, rng(cfg.seed), cfg.slack ?? 0),
    [cfg.kind, cfg.pair, cfg.stage, cfg.seed, cfg.slack],
  );
  const hand = useMemo(
    () => drawHand(deck, rng(cfg.seed * 7 + 1)),
    [deck, cfg.seed],
  );
  const starts = useMemo(
    () =>
      MODELS.map((m, i) => m.setup(deck, cfg.stage, rng(cfg.seed * 13 + i))),
    [deck, cfg.stage, cfg.seed],
  );
  const mi = Math.max(
    0,
    MODELS.findIndex((m) => m.id === cfg.model),
  );
  const model = MODELS[mi]!;
  const [start, setStart] = useState<TurnState>(starts[mi]!);
  const [state, setState] = useState<TurnState>(starts[mi]!);
  const [played, setPlayed] = useState<number[]>([]);
  const [shake, setShake] = useState<number | null>(null);
  const [rerolled, setRerolled] = useState(false);
  const [pick, setPick] = useState<number | null>(null);
  const k = `${mi}|${cfg.kind}|${cfg.pair}|${cfg.stage}|${cfg.seed}|${cfg.slack ?? 0}`;
  const [kk, setKk] = useState(k);

  const cur = kk === k ? start : starts[mi]!;
  const results = useMemo(
    () =>
      MODELS.map((m, i) =>
        solve(m, m.id === model.id ? cur : starts[i]!, hand),
      ),
    [hand, starts, cur, model.id],
  );
  if (kk !== k) {
    setKk(k);
    setStart(starts[mi]!);
    setState(starts[mi]!);
    setPlayed([]);
    setRerolled(false);
    setPick(null);
    return null;
  }
  const hours = hoursFor(cfg.kind, pair);

  const tap = (i: number) => {
    if (played.includes(i)) return;
    const v = model.check(state, hand[i]!);
    if (!v.ok) {
      setShake(i);
      setTimeout(() => setShake(null), 420);
      return;
    }
    setState(model.play(state, hand[i]!));
    setPlayed([...played, i]);
  };
  const reset = () => {
    setState(start);
    setPlayed([]);
  };
  const reroll = () => {
    if (pick === null || rerolled || played.length) return;
    const r = rng(cfg.seed * 31 + pick + 5);
    const faces = Object.keys(
      start.pool!.reduce(
        (m, h) => ({ ...m, [h]: 1 }),
        {} as Record<string, number>,
      ),
    );
    const all = hours.filter((h) => deck.some((c) => c.colors.includes(h)));
    const opts = all.length ? all : faces;
    const pool = [...start.pool!];
    pool[pick] = opts[Math.floor(r() * opts.length)]!;
    const ns = { ...start, pool, energy: pool.length };
    setStart(ns);
    setState(ns);
    setRerolled(true);
    setPick(null);
  };

  const res = results[mi]!;
  return (
    <section className="lab lab-hand">
      <div className="controls">
        <Chips
          label="Deck"
          value={cfg.kind}
          options={DECK_KINDS}
          onChange={(kind) => set({ ...cfg, kind })}
        />
        <Chips
          label="When"
          value={cfg.stage}
          options={STAGES}
          onChange={(stage) => set({ ...cfg, stage })}
        />
        <Chips
          label="Rewards"
          value={cfg.slack ?? 0}
          options={[
            { id: 0, name: "Live: playable when taken" },
            { id: 1, name: "Old: 1 short allowed" },
          ]}
          onChange={(slack) => set({ ...cfg, slack })}
        />
        <label className="pairpick">
          <span className="chips-label">Hours</span>
          <select
            id="hand-pair"
            value={cfg.pair}
            onChange={(e) => set({ ...cfg, pair: Number(e.target.value) })}
          >
            {pairs.map((p, i) => (
              <option key={i} value={i}>
                {hname(p[0])} + {hname(p[1])}
              </option>
            ))}
          </select>
          <span className="deckhours">
            {hours.map((h) => (
              <Glyph key={h} h={h} size={16} />
            ))}
          </span>
        </label>
      </div>

      <div className="models scroll" role="tablist" aria-label="Mana rule">
        {MODELS.map((m, i) => (
          <button
            key={m.id}
            role="tab"
            aria-selected={i === mi}
            className={`model ${i === mi ? "on" : ""}`}
            onClick={() => set({ ...cfg, model: m.id })}
          >
            <span className="model-name">{m.name}</span>
            <span
              className={`model-stat ${results[i]!.stranded.length ? "bad" : ""}`}
            >
              {results[i]!.stranded.length
                ? `${results[i]!.stranded.length} stuck`
                : "all live"}
            </span>
          </button>
        ))}
      </div>
      <p className="rule">{model.rule}</p>

      <div className="table">
        <div className="hud">
          {!start.pool && (
            <div className="lantern" aria-label={`${state.energy} Energy left`}>
              <span className="num">{state.energy}</span>
              <span className="unit">Energy</span>
            </div>
          )}
          {start.att && (
            <div className="atts">
              {hours.map((h) => (
                <div
                  key={h}
                  className="att"
                  style={{ ["--h" as string]: hex(h) }}
                >
                  <Glyph h={h} size={16} />
                  <span className="num">
                    {(start.att![h] ?? 0) + (state.surge?.[h] ?? 0)}
                  </span>
                  {(state.surge?.[h] ?? 0) > 0 && (
                    <span className="plus">+{state.surge![h]}</span>
                  )}
                  {(state.charge?.[h] ?? 0) > 0 && (
                    <span className="charge">
                      {"●".repeat(state.charge![h]!)}
                    </span>
                  )}
                </div>
              ))}
              <span className="hud-note">
                {model.id === "live"
                  ? "Attunement from deck pips · ● Charge gained"
                  : "Attunement from Shrines · +Surge this turn"}
              </span>
            </div>
          )}
          {start.pool && (
            <div className="pool">
              {poolView(start.pool, state.pool ?? []).map((u, i) => (
                <Mana
                  key={i}
                  h={u.h}
                  kind={
                    model.id.startsWith("wheel")
                      ? "crystal"
                      : model.id === "lands"
                        ? "source"
                        : "die"
                  }
                  spent={u.spent}
                  picked={pick === i}
                  onClick={
                    model.id === "dice" && !rerolled && !played.length
                      ? () => setPick(i)
                      : undefined
                  }
                />
              ))}
              {start.pool.length === 0 && (
                <span className="empty">No mana</span>
              )}
              <span className="hud-note">
                {model.id === "dice"
                  ? rerolled
                    ? "Reroll used."
                    : pick === null
                      ? "Tap a die to reroll it once."
                      : ""
                  : model.id === "lands"
                    ? start.note
                    : "Crystals slotted to match the deck."}
                {state.pool && played.length
                  ? ` ${state.pool.length} left.`
                  : ""}
              </span>
              {model.id === "dice" && pick !== null && (
                <button className="btn small" onClick={reroll}>
                  Reroll
                </button>
              )}
            </div>
          )}
        </div>

        <div className="hand-row">
          {hand.map((c, i) => {
            const v = played.includes(i) ? { ok: true } : model.check(state, c);
            return (
              <button
                key={i}
                className={`slot ${played.includes(i) ? "played" : ""} ${shake === i ? "shake" : ""}`}
                onClick={() => tap(i)}
                aria-label={`${c.name}${v.ok ? "" : `: ${v.text}`}`}
              >
                <CardView c={c} dim={!v.ok && !played.includes(i)} />
                {!played.includes(i) && !v.ok && (
                  <span className={`why ${v.why}`}>{v.text}</span>
                )}
                {played.includes(i) && (
                  <span className="why played">Played</span>
                )}
              </button>
            );
          })}
        </div>
        <div className="actions">
          <button className="btn" onClick={reset} disabled={!played.length}>
            Undo turn
          </button>
          <button
            className="btn primary"
            onClick={() => set({ ...cfg, seed: cfg.seed + 1 })}
          >
            Next hand
          </button>
        </div>
        <p className="verdict">
          Best turn here: {res.cards} card{res.cards === 1 ? "" : "s"},{" "}
          {res.spent} of {res.ideal} Energy.{" "}
          {res.stranded.length
            ? `${res.stranded.length} affordable card${res.stranded.length === 1 ? "" : "s"} stuck on color.`
            : res.spent < res.ideal
              ? "Colors cap what you can spend."
              : "Color blocks nothing."}
        </p>
      </div>

      <div className="compare">
        <h3>This hand under every rule</h3>
        {MODELS.map((m, i) => {
          const r = results[i]!;
          return (
            <button
              key={m.id}
              className={`crow ${i === mi ? "on" : ""}`}
              onClick={() => set({ ...cfg, model: m.id })}
            >
              <span className="crow-name">{m.name}</span>
              <Bar
                value={r.spent}
                max={Math.max(...results.map((x) => x.ideal), 1)}
                color={r.stranded.length ? "var(--warn)" : "var(--ok)"}
                label={`${r.spent} Energy used`}
              />
              <span className="crow-stuck">
                {r.stranded.length
                  ? `Stuck: ${r.stranded.map((id) => hand.find((c) => c.id === id)!.name).join(", ")}`
                  : r.spent < r.ideal
                    ? `Colors cap the turn: ${r.ideal - r.spent} mana unusable`
                    : r.ideal < Math.max(...results.map((x) => x.ideal))
                      ? "Less mana this turn"
                      : "Nothing blocked by color"}
              </span>
            </button>
          );
        })}
      </div>

      <div className="tradeoff">
        <div>
          <h4>Gains</h4>
          <p>{model.gains}</p>
        </div>
        <div>
          <h4>Costs</h4>
          <p>{model.costs}</p>
        </div>
      </div>
      <p className="fine">
        Same deck and hand for every rule. Deck: {deck.length} real cards,
        drafted with the{" "}
        {cfg.slack
          ? "old reward rule, so some cards can sit 1 Attunement short"
          : "live reward rule, so every card met its gate when taken"}
        . Colored rules charge each card’s printed pips (at least 1) in its
        Hour; the rest is generic.
      </p>
    </section>
  );
}
export type { CardDef };

/** Remaining units first (in start order), then the spent ones greyed. */
function poolView(start: string[], left: string[]) {
  const rest = [...left];
  const live: { h: string; spent: boolean }[] = [];
  const gone: { h: string; spent: boolean }[] = [];
  for (const h of start) {
    const i = rest.indexOf(h);
    if (i >= 0) {
      rest.splice(i, 1);
      live.push({ h, spent: false });
    } else gone.push({ h, spent: true });
  }
  return [...live, ...gone];
}
