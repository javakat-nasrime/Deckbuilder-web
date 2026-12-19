import "../src/ui/styles.css";
import "../src/ui/noir.css";
import "./lab.css";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { HandLab, type HandCfg } from "./HandLab.js";
import { NumbersLab } from "./NumbersLab.js";
import { RunLab, type RunCfg } from "./RunLab.js";
import { TradeoffLab } from "./TradeoffLab.js";

type Tab = "hand" | "run" | "numbers" | "tradeoffs";
const TABS: { id: Tab; name: string; sub: string }[] = [
  { id: "hand", name: "Hand", sub: "Same hand, five mana rules" },
  { id: "run", name: "Run", sub: "Reward screens under each color rule set" },
  {
    id: "numbers",
    name: "Numbers",
    sub: "Thousands of hands and runs, in your browser",
  },
  {
    id: "tradeoffs",
    name: "Trade-offs",
    sub: "Every rule scored, each score with a demo",
  },
];
interface Saved {
  tab: Tab;
  hand: HandCfg;
  run: RunCfg;
}
const DEFAULT: Saved = {
  tab: "hand",
  hand: { kind: "splash", pair: 6, stage: 2, seed: 4, model: "live" },
  run: { set: "live", starter: 6, seed: 3, picks: [] },
};
const hot = (
  window as unknown as {
    claude?: {
      hot?: {
        snapshot(f: () => unknown): void;
        ready?(f: (d: unknown) => void): void;
        data?: unknown;
      };
    };
  }
).claude?.hot;

function App({ init }: { init: Saved }) {
  const fromHash = () =>
    (TABS.find((t) => `#${t.id}` === location.hash)?.id ?? null) as Tab | null;
  const [s, setS] = useState<Saved>({ ...init, tab: fromHash() ?? init.tab });
  useEffect(() => {
    hot?.snapshot(() => s);
  }, [s]);
  useEffect(() => {
    const f = () => {
      const t = fromHash();
      if (t) setS((x) => ({ ...x, tab: t }));
    };
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  const tab = (t: Tab, model?: string) => {
    history.replaceState(null, "", `#${t}`);
    setS((x) => ({
      ...x,
      tab: t,
      hand: model && t === "hand" ? { ...x.hand, model } : x.hand,
    }));
    scrollTo(0, 0);
  };
  const cur = TABS.find((t) => t.id === s.tab)!;
  return (
    <div className="labapp">
      <header className="top">
        <h1>Mana lab</h1>
        <p>{cur.sub}</p>
      </header>
      <main>
        {s.tab === "hand" && (
          <HandLab cfg={s.hand} set={(hand) => setS({ ...s, hand })} />
        )}
        {s.tab === "run" && (
          <RunLab cfg={s.run} set={(run) => setS({ ...s, run })} />
        )}
        {s.tab === "numbers" && <NumbersLab />}
        {s.tab === "tradeoffs" && (
          <TradeoffLab go={(t, m) => tab(t === "numbers" ? "numbers" : t, m)} />
        )}
      </main>
      <nav className="tabs" aria-label="Chapters">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`tab ${t.id === s.tab ? "on" : ""}`}
            aria-current={t.id === s.tab ? "page" : undefined}
            onClick={() => tab(t.id)}
          >
            {t.name}
          </button>
        ))}
      </nav>
    </div>
  );
}

const start = (d: unknown) => {
  const init =
    d && typeof d === "object" && "tab" in (d as object)
      ? { ...DEFAULT, ...(d as Saved) }
      : DEFAULT;
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App init={init} />
    </StrictMode>,
  );
};
if (hot?.ready) hot.ready(start);
else start(hot?.data ?? {});
