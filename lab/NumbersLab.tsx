import { useState } from "react";
import { getCard } from "../src/engine/content.js";
import { buildDeck, DECK_KINDS, drawHand, type DeckKind } from "./decks.js";
import { MODELS, rng, solve, type Stage } from "./models.js";
import { replay } from "./RunLab.js";
import { RULE_SETS, startersFor } from "./ruleSets.js";
import { pairs } from "./ui.js";

type HandRes = Record<
  DeckKind,
  Record<
    string,
    { stranded: number; afford: number; lost: number; ideal: number }
  >
>;
interface SetRes {
  screens: number;
  none: number;
  locked: number;
  offers: number;
  both: number;
  bothN: number;
  two: number;
  runs: number;
}
const tick = () => new Promise((r) => setTimeout(r, 0));
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0);

export function NumbersLab() {
  const [stage, setStage] = useState<Stage>(2);
  const [hand, setHand] = useState<HandRes | null>(null);
  const [hp, setHp] = useState(0);
  const [sets, setSets] = useState<Record<string, SetRes>>({});
  const [sp, setSp] = useState(0);
  const [busy, setBusy] = useState(false);

  const runHands = async () => {
    setBusy(true);
    const out = {} as HandRes;
    const N = 240;
    for (let k = 0; k < DECK_KINDS.length; k++) {
      const kind = DECK_KINDS[k]!.id;
      out[kind] = Object.fromEntries(
        MODELS.map((m) => [
          m.id,
          { stranded: 0, afford: 0, lost: 0, ideal: 0 },
        ]),
      );
      for (let i = 0; i < N; i++) {
        const seed = 1000 + i;
        const deck = buildDeck(
          kind,
          pairs[i % pairs.length]!,
          stage,
          rng(seed),
        );
        const h = drawHand(deck, rng(seed * 7 + 1));
        MODELS.forEach((m, j) => {
          const st = m.setup(deck, stage, rng(seed * 13 + j));
          const r = solve(m, st, h);
          const budget = st.pool ? st.pool.length : st.energy;
          const o = out[kind][m.id]!;
          o.stranded += r.stranded.length;
          o.afford += h.filter((c) => c.cost <= budget).length;
          o.lost += r.ideal - r.spent;
          o.ideal += r.ideal;
        });
        if (i % 40 === 0) {
          setHp((k * N + i) / (DECK_KINDS.length * N));
          await tick();
        }
      }
    }
    setHand(out);
    setHp(1);
    setBusy(false);
  };

  const runSets = async () => {
    setBusy(true);
    const out: Record<string, SetRes> = {};
    const N = 120;
    for (let k = 0; k < RULE_SETS.length; k++) {
      const s = RULE_SETS[k]!;
      const o: SetRes = {
        screens: 0,
        none: 0,
        locked: 0,
        offers: 0,
        both: 0,
        bothN: 0,
        two: 0,
        runs: 0,
      };
      const st = startersFor(s);
      for (let i = 0; i < N; i++) {
        const { screens, ctx, run } = replay(
          s,
          st[i % st.length]!,
          500 + i,
          [],
          60,
        );
        o.runs++;
        screens.forEach((scr, j) => {
          o.screens++;
          o.offers += scr.offers.length;
          const lk = scr.offers.filter((x) => x.locked).length;
          o.locked += lk;
          if (lk === scr.offers.length) o.none++;
          if (j < 5 && scr.hours.length >= 2) {
            o.bothN++;
            const hs = new Set(
              scr.offers.flatMap((x) => getCard(ctx.content, x.id).colors),
            );
            if (scr.hours.slice(0, 2).every((h) => hs.has(h))) o.both++;
          }
        });
        // Two-Hour identity proxy at the end of the replay: top two Hours hold 80%+ of drafted colored cards, second has 2+.
        const add: Record<string, number> = {};
        for (const id of run.deck) {
          const c = getCard(ctx.content, id);
          if (c.rarity === "basic") continue;
          for (const h of c.colors)
            add[h] = (add[h] ?? 0) + 1 / c.colors.length;
        }
        const v = Object.values(add).sort((a, b) => b - a);
        const tot = v.reduce((a, b) => a + b, 0);
        if (
          tot >= 4 &&
          (v[0] ?? 0) + (v[1] ?? 0) >= 0.8 * tot &&
          (v[1] ?? 0) >= 2
        )
          o.two++;
        if (i % 20 === 0) {
          setSp((k * N + i) / (RULE_SETS.length * N));
          await tick();
        }
      }
      out[s.id] = o;
      setSets({ ...out });
    }
    setSp(1);
    setBusy(false);
  };

  const maxS = 60;
  return (
    <section className="lab lab-numbers">
      <div className="block">
        <h3>How often color strands a card in hand</h3>
        <p className="rule">
          Share of affordable cards that no order of play can cast because of
          color. 240 hands per deck, real cards, every rule on the same hand.
        </p>
        <div className="controls">
          <div className="chips" role="radiogroup" aria-label="When">
            <span className="chips-label">When</span>
            {([1, 2, 3] as Stage[]).map((s) => (
              <button
                key={s}
                role="radio"
                aria-checked={s === stage}
                className={`chip ${s === stage ? "on" : ""}`}
                onClick={() => setStage(s)}
              >
                Act {s}
              </button>
            ))}
          </div>
          <button className="btn primary" disabled={busy} onClick={runHands}>
            {hand ? "Run again" : "Run 1,200 hands"}
          </button>
        </div>
        {busy && hp < 1 && <progress value={hp} max={1} />}
        {hand && (
          <p className="fine">
            Decks are drafted under the live reward rule, which only offers
            cards that meet their gate once taken. That is why the live model
            reads 0% here; its risk sits in the reward screens, shown below and
            in the Run chapter.
          </p>
        )}
        {hand && (
          <div className="grid">
            {DECK_KINDS.map((k) => (
              <div key={k.id} className="group">
                <h4>{k.name}</h4>
                {MODELS.map((m) => {
                  const o = hand[k.id][m.id]!;
                  const v = pct(o.stranded, o.afford);
                  return (
                    <div key={m.id} className="hbar">
                      <span className="hbar-name">{m.name}</span>
                      <span className="hbar-track">
                        <span
                          className={`hbar-fill ${m.id === "live" ? "accent" : ""}`}
                          style={{
                            width: `${Math.min(100, (100 * v) / maxS)}%`,
                          }}
                        />
                      </span>
                      <span className="hbar-val">{v}%</span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="block">
        <h3>What each rule set offers over a run</h3>
        <p className="rule">
          The real engine replays 120 seeded runs per rule set; fights are
          auto-won and the simulator’s drafting bot picks. Rule sets come from
          the colors redesign thread.
        </p>
        <button className="btn primary" disabled={busy} onClick={runSets}>
          {Object.keys(sets).length ? "Run again" : "Replay 1,200 runs"}
        </button>
        {busy && sp < 1 && <progress value={sp} max={1} />}
        {Object.keys(sets).length > 0 && (
          <div className="sets">
            <div className="sets-head">
              <span />
              <span>No playable card</span>
              <span>First 5 show both Hours</span>
              <span>Two-Hour deck at run end</span>
            </div>
            {RULE_SETS.filter((s) => sets[s.id]).map((s) => {
              const o = sets[s.id]!;
              const cells = [
                {
                  v: pct(o.none, o.screens),
                  good: (x: number) => x === 0,
                  fmt: (x: number) => (o.none && x === 0 ? "<1%" : `${x}%`),
                },
                {
                  v: pct(o.both, o.bothN),
                  good: (x: number) => x >= 90,
                  fmt: (x: number) => `${x}%`,
                },
                {
                  v: pct(o.two, o.runs),
                  good: (x: number) => x >= 90,
                  fmt: (x: number) => `${x}%`,
                },
              ];
              return (
                <div key={s.id} className="sets-row">
                  <span className="sets-name">{s.name}</span>
                  {cells.map((c, i) => (
                    <span
                      key={i}
                      className={`cell ${c.good(c.v) ? "pass" : "fail"}`}
                    >
                      <span
                        className="cell-fill"
                        style={{ width: `${c.v}%` }}
                      />
                      <span className="cell-val">{c.fmt(c.v)}</span>
                    </span>
                  ))}
                </div>
              );
            })}
            <p className="fine">
              Teal = meets the pass mark set in the colors thread (0 locked
              screens; 90%+). These are quick in-browser replays; the thread’s
              10,000-run numbers are the reference.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
