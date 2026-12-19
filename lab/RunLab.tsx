import { useEffect, useMemo, useState } from "react";
import { getCard } from "../src/engine/content.js";
import {
  attunementNow,
  startRun,
  stepRun,
  winCombatForSim,
  type RunState,
} from "../src/engine/run.js";
import type { Ctx } from "../src/engine/rules.js";
import { BOTS, labRunAction } from "../src/sim/colorBots.js";
import { CardView } from "../src/ui/components/Card.js";
import { ctxFor, RULE_SETS, startersFor, type RuleSet } from "./ruleSets.js";
import { Glyph, hex, hname } from "./ui.js";

export interface RunCfg {
  set: string;
  starter: number;
  seed: number;
  /** Picks so far (card id or null for skip), replayed to rebuild the run. */
  picks: (string | null)[];
}
interface Screen {
  act: number;
  hours: string[];
  att: Record<string, number>;
  offers: { id: string; locked: boolean }[];
  taken: string | null | undefined;
}

const botFor = (set: RuleSet) => (set.start === "lead" ? BOTS.open : BOTS.pair);

/** Advance to the next reward screen: fights auto-won, shops/rests/events by the bot. */
function advance(run: RunState, ctx: Ctx, set: RuleSet) {
  let guard = 0;
  while (
    run.phase !== "reward" &&
    run.phase !== "won" &&
    run.phase !== "lost" &&
    ++guard < 500
  ) {
    if (run.phase === "combat") winCombatForSim(run, ctx);
    else stepRun(run, ctx, labRunAction(run, ctx, botFor(set)));
  }
}
function screenOf(run: RunState, ctx: Ctx): Screen {
  const att = attunementNow(run, ctx);
  return {
    act: run.act,
    hours: [...run.colors],
    att: Object.fromEntries(run.colors.map((h) => [h, att[h] ?? 0])),
    offers: run.rewardCards.map((id) => {
      const c = getCard(ctx.content, id);
      const a = ctx.rules.offerCountsOwnPips
        ? attunementNow(run, ctx, [...run.deck, id])
        : att;
      return {
        id,
        locked: Object.entries(c.req).some(([h, v]) => (a[h] ?? 0) < (v ?? 0)),
      };
    }),
    taken: undefined,
  };
}

/** Rebuild a run from its seed and picks. Deterministic, so it also restores after reload. */
export function replay(
  set: RuleSet,
  starterId: string,
  seed: number,
  picks: (string | null)[],
  botAfter = 0,
) {
  const ctx = ctxFor(set);
  const run = startRun(ctx, { seed, starterId });
  const screens: Screen[] = [];
  advance(run, ctx, set);
  let k = 0;
  while (run.phase === "reward" && (k < picks.length || botAfter > 0)) {
    const s = screenOf(run, ctx);
    let pick: string | null;
    if (k < picks.length) pick = picks[k]!;
    else {
      const a = labRunAction(run, ctx, botFor(set));
      pick = a.type === "pickCard" ? a.cardId : null;
      botAfter--;
    }
    s.taken = pick;
    screens.push(s);
    stepRun(run, ctx, { type: "pickCard", cardId: pick });
    advance(run, ctx, set);
    k++;
  }
  return { run, ctx, screens };
}

export function RunLab({
  cfg,
  set,
}: {
  cfg: RunCfg;
  set: (c: RunCfg) => void;
}) {
  const rs = RULE_SETS.find((r) => r.id === cfg.set) ?? RULE_SETS[0]!;
  const starters = startersFor(rs);
  const starterId = starters[cfg.starter % starters.length]!;
  const { run, ctx, screens } = useMemo(
    () => replay(rs, starterId, cfg.seed, cfg.picks),
    [rs, starterId, cfg.seed, cfg.picks],
  );
  const [peek, setPeek] = useState<number | null>(null);
  const [cmp, setCmp] = useState("rec");
  useEffect(() => setPeek(null), [cfg.set, cfg.seed, cfg.starter]);
  const now = run.phase === "reward" ? screenOf(run, ctx) : null;
  const att = attunementNow(run, ctx);
  const deckHours: Record<string, number> = {};
  for (const id of run.deck) {
    const c = getCard(ctx.content, id);
    if (c.rarity === "basic") continue;
    for (const h of c.colors) deckHours[h] = (deckHours[h] ?? 0) + 1;
  }
  const take = (id: string | null) =>
    set({ ...cfg, picks: [...cfg.picks, id] });
  const bot = (n: number) => {
    const r = replay(rs, starterId, cfg.seed, cfg.picks, n);
    set({ ...cfg, picks: r.screens.map((s) => s.taken ?? null) });
  };
  const allHours = [...new Set([...run.colors, ...Object.keys(deckHours)])];
  const shown = peek !== null ? screens[peek]! : null;

  const cmpSet = RULE_SETS.find((r) => r.id === cmp)!;
  const side = useMemo(
    () =>
      [rs, cmpSet].map(
        (s) =>
          replay(
            s,
            startersFor(s)[cfg.starter % startersFor(s).length]!,
            cfg.seed,
            [],
            5,
          ).screens,
      ),
    [rs, cmpSet, cfg.seed, cfg.starter],
  );

  return (
    <section className="lab lab-run">
      <div className="controls">
        <label className="pairpick wide">
          <span className="chips-label">Rules</span>
          <select
            id="run-set"
            value={rs.id}
            onChange={(e) => set({ ...cfg, set: e.target.value, picks: [] })}
          >
            {RULE_SETS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
        <label className="pairpick">
          <span className="chips-label">Start</span>
          <select
            id="run-starter"
            value={cfg.starter % starters.length}
            onChange={(e) =>
              set({ ...cfg, starter: Number(e.target.value), picks: [] })
            }
          >
            {starters.map((s, i) => (
              <option key={s} value={i}>
                {s.replace("mono_", "").split("_").map(hname).join(" + ")}
              </option>
            ))}
          </select>
        </label>
        <button
          className="btn small"
          onClick={() => set({ ...cfg, seed: cfg.seed + 1, picks: [] })}
        >
          New seed
        </button>
      </div>
      <p className="rule">{rs.summary}</p>

      <div className="table">
        <div className="runhead">
          <span className="act">Act {run.act}</span>
          <span className="screenno">
            {run.phase === "won"
              ? "Run complete"
              : `Reward ${screens.length + 1}`}
          </span>
          <div className="atts">
            {allHours.map((h) => (
              <div
                key={h}
                className={`att ${run.colors.includes(h) ? "" : "off"}`}
                style={{ ["--h" as string]: hex(h) }}
              >
                <Glyph h={h} size={16} />
                <span className="num">{att[h] ?? 0}</span>
                <span className="cards">{deckHours[h] ?? 0} cards</span>
              </div>
            ))}
            <span className="hud-note">
              Attunement · cards drafted per Hour
            </span>
          </div>
        </div>

        {now && !shown && (
          <>
            <div className="offer-row">
              {now.offers.map((o) => (
                <button
                  key={o.id}
                  className="slot"
                  onClick={() => !o.locked && take(o.id)}
                  aria-label={`${getCard(ctx.content, o.id).name}${o.locked ? ", locked" : ""}`}
                >
                  <CardView
                    c={getCard(ctx.content, o.id)}
                    att={
                      ctx.rules.offerCountsOwnPips
                        ? attunementNow(run, ctx, [...run.deck, o.id])
                        : att
                    }
                  />
                  <span className={`why ${o.locked ? "color" : "ok"}`}>
                    {o.locked ? "Locked" : "Take"}
                  </span>
                </button>
              ))}
            </div>
            <div className="actions">
              <button className="btn" onClick={() => take(null)}>
                Skip
              </button>
              <button className="btn" onClick={() => bot(1)}>
                Bot picks
              </button>
              <button className="btn primary" onClick={() => bot(5)}>
                Bot ×5
              </button>
            </div>
          </>
        )}
        {shown && (
          <div className="peek">
            <p>
              Reward {peek! + 1}, act {shown.act}. Attunement then:{" "}
              {Object.entries(shown.att)
                .map(([h, v]) => `${hname(h)} ${v}`)
                .join(", ")}
              .
            </p>
            <div className="offer-row small">
              {shown.offers.map((o) => (
                <div
                  key={o.id}
                  className={`slot ${shown.taken === o.id ? "taken" : ""}`}
                >
                  <CardView c={getCard(ctx.content, o.id)} dim={o.locked} />
                  <span
                    className={`why ${o.locked ? "color" : shown.taken === o.id ? "ok" : ""}`}
                  >
                    {o.locked ? "Locked" : shown.taken === o.id ? "Taken" : ""}
                  </span>
                </div>
              ))}
            </div>
            <button className="btn" onClick={() => setPeek(null)}>
              Back to current
            </button>
          </div>
        )}
        {run.phase === "won" && !shown && (
          <p className="verdict">
            Run complete. Tap a square below to revisit any screen.
          </p>
        )}

        <div className="timeline" aria-label="Reward screens so far">
          {screens.map((s, i) => {
            const locked = s.offers.filter((o) => o.locked).length;
            const t = s.taken ? getCard(ctx.content, s.taken) : null;
            return (
              <button
                key={i}
                className={`tick ${locked === s.offers.length ? "none" : locked ? "some" : ""} ${peek === i ? "on" : ""}`}
                style={{
                  ["--h" as string]:
                    t && t.colors[0] ? hex(t.colors[0]) : "#3a3344",
                }}
                onClick={() => setPeek(i)}
                aria-label={`Reward ${i + 1}: ${locked} locked, ${t ? `took ${t.name}` : "skipped"}`}
              >
                {s.act !== screens[i - 1]?.act ? (
                  <span className="actmark">{s.act}</span>
                ) : null}
              </button>
            );
          })}
          {screens.length === 0 && (
            <span className="hud-note">
              Each pick adds a square, filled with the Hour you took. A red rim
              means a locked card was offered.
            </span>
          )}
        </div>
      </div>

      <div className="compare">
        <h3>Same seed, first five rewards</h3>
        <label className="pairpick wide">
          <span className="chips-label">Against</span>
          <select
            id="run-cmp"
            value={cmp}
            onChange={(e) => setCmp(e.target.value)}
          >
            {RULE_SETS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
        <div className="sides">
          {[rs, cmpSet].map((s, k) => (
            <div key={s.id + k} className="side">
              <h4>{s.name}</h4>
              {side[k]!.map((scr, i) => (
                <div key={i} className="mini">
                  <span className="mini-n">{i + 1}</span>
                  <span className="mini-cards">
                    {scr.offers.map((o) => {
                      const c = getCard(ctx.content, o.id);
                      return (
                        <span
                          key={o.id}
                          className={`mini-card ${o.locked ? "locked" : ""} ${scr.taken === o.id ? "taken" : ""}`}
                          style={{
                            ["--h" as string]: c.colors[0]
                              ? hex(c.colors[0])
                              : "#c9cff5",
                          }}
                        >
                          {c.name}
                        </span>
                      );
                    })}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
        <p className="fine">
          Bot picks on both sides. Bold = taken, struck = locked. Fights are
          auto-won so every reward screen is reached; shops, rests and events
          are played by the same bot the simulator uses.
        </p>
      </div>
    </section>
  );
}
