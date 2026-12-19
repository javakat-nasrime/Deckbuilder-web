/** Shared pieces for guided slide decks: prompts, playable hand, deck shell. */
import { useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { CardDef } from '../src/engine/types.js';
import { CardView } from '../src/ui/components/Card.js';
import { MODELS, type TurnState } from './models.js';
import { Glyph, hex, Mana } from './ui.js';

const M = Object.fromEntries(MODELS.map((m) => [m.id, m]));
/* ------------------------------------------------------------ shared bits */
export function Try({ children, done }: { children: ReactNode; done?: boolean }) {
  return <p className={`try ${done ? 'done' : ''}`}>{done ? '✓ ' : 'Try: '}{children}</p>;
}
export function Shows({ show, children }: { show: boolean; children: ReactNode }) {
  return <div className={`shows ${show ? 'on' : ''}`} aria-hidden={!show}>{show ? children : null}</div>;
}

/** A hand you can tap under one model. Reports stuck taps. */
export function PlayHand({ model, start, hand, onTap }: { model: string; start: TurnState; hand: CardDef[]; onTap?: (ok: boolean) => void }) {
  const m = M[model]!;
  const [st, setSt] = useState(start);
  const [played, setPlayed] = useState<number[]>([]);
  const [shake, setShake] = useState(-1);
  useEffect(() => {
    setSt(start);
    setPlayed([]);
  }, [start, model]);
  return (
    <>
      <div className="hud">
        {start.pool ? (
          <div className="pool">
            {pool(start.pool, st.pool ?? []).map((u, i) => (
              <Mana key={i} h={u.h} kind={model.startsWith('wheel') ? 'crystal' : model === 'lands' ? 'source' : 'die'} spent={u.spent} />
            ))}
            {start.pool.length === 0 && <span className="empty">No mana</span>}
          </div>
        ) : (
          <>
            <div className="lantern">
              <span className="num">{st.energy}</span>
              <span className="unit">Energy</span>
            </div>
            <div className="atts">
              {Object.entries(start.att ?? {}).map(([h, v]) => (
                <div key={h} className="att" style={{ ['--h' as string]: hex(h) }}>
                  <Glyph h={h} size={16} />
                  <span className="num">{v}</span>
                  {(st.charge?.[h] ?? 0) > 0 && <span className="charge">{'●'.repeat(st.charge![h]!)}</span>}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      {start.note && <p className="hud-note">{start.note}</p>}
      <div className="hand-row">
        {hand.map((c, i) => {
          const v = played.includes(i) ? { ok: true } : m.check(st, c);
          return (
            <button
              key={i}
              className={`slot ${played.includes(i) ? 'played' : ''} ${shake === i ? 'shake' : ''}`}
              onClick={() => {
                if (played.includes(i)) return;
                onTap?.(v.ok);
                if (!v.ok) {
                  setShake(i);
                  setTimeout(() => setShake(-1), 420);
                  return;
                }
                setSt(m.play(st, c));
                setPlayed([...played, i]);
              }}
            >
              <CardView c={c} dim={!v.ok && !played.includes(i)} />
              <span className={`why ${v.ok ? '' : v.why}`}>{played.includes(i) ? 'Played' : v.ok ? '' : v.text}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}
export function pool(start: string[], left: string[]) {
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

const hot = (window as unknown as { claude?: { hot?: { snapshot(f: () => unknown): void; ready?(f: (d: unknown) => void): void; data?: unknown } } }).claude?.hot;

export interface Slide {
  title: string;
  body: () => ReactNode;
}

function Tour({ first, slides: SLIDES, kicker }: { first: number; slides: Slide[]; kicker: string }) {
  const fromHash = () => {
    const m = /^#s(\d+)$/.exec(location.hash);
    return m ? Math.min(SLIDES.length - 1, Math.max(0, Number(m[1]) - 1)) : null;
  };
  const [i, setI] = useState(fromHash() ?? first);
  useEffect(() => {
    hot?.snapshot(() => ({ i }));
    history.replaceState(null, '', `#s${i + 1}`);
  }, [i]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setI((x) => Math.min(SLIDES.length - 1, x + 1));
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1));
    };
    const h = () => {
      const n = fromHash();
      if (n !== null) setI(n);
    };
    addEventListener('keydown', k);
    addEventListener('hashchange', h);
    return () => {
      removeEventListener('keydown', k);
      removeEventListener('hashchange', h);
    };
  }, []);
  const go = (n: number) => {
    setI(n);
    scrollTo(0, 0);
  };
  const s = SLIDES[i]!;
  return (
    <div className="tour">
      <header className="tour-top">
        <span className="kicker">{kicker} · {i + 1} / {SLIDES.length}</span>
        <div className="dots">
          {SLIDES.map((_, n) => (
            <button key={n} className={`dot ${n === i ? 'on' : n < i ? 'past' : ''}`} onClick={() => go(n)} aria-label={`Slide ${n + 1}`} />
          ))}
        </div>
      </header>
      <main className="slide" key={i}>
        <h1>{s.title}</h1>
        {s.body()}
      </main>
      <nav className="tour-nav">
        <button className="btn" disabled={i === 0} onClick={() => go(i - 1)}>Back</button>
        <button className="btn primary" disabled={i === SLIDES.length - 1} onClick={() => go(i + 1)}>
          {i === 0 ? 'Show me' : 'Next'}
        </button>
      </nav>
    </div>
  );
}

export function mountDeck(slides: Slide[], kicker: string) {
  const start = (d: unknown) => {
    const first = d && typeof d === 'object' && typeof (d as { i?: number }).i === 'number' ? (d as { i: number }).i : 0;
    createRoot(document.getElementById('root')!).render(<Tour first={first} slides={slides} kicker={kicker} />);
  };
  if (hot?.ready) hot.ready(start);
  else start(hot?.data ?? {});
}
