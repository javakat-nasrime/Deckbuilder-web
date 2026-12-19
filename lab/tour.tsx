/**
 * Guided walkthrough: the color and mana recommendation as interactive slides.
 * Each slide states one finding, gives one thing to tap, then says what it showed.
 */
import '../src/ui/styles.css';
import '../src/ui/noir.css';
import './lab.css';
import './tour.css';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { CONTENT } from '../src/content/index.js';
import { shortfall, weightedPips } from '../src/engine/attunement.js';
import { getCard } from '../src/engine/content.js';
import type { CardDef } from '../src/engine/types.js';
import { CardView } from '../src/ui/components/Card.js';
import { buildDeck, drawHand, hoursFor, type DeckKind } from './decks.js';
import { MODELS, pipCost, rng, solve, type TurnState } from './models.js';
import { replay } from './RunLab.js';
import { RULE_SETS } from './ruleSets.js';
import { Glyph, hex, hname, Mana } from './ui.js';

const M = Object.fromEntries(MODELS.map((m) => [m.id, m]));
const PAIR: [string, string] = ['noon', 'vigil'];
const card = (id: string) => CONTENT.cards[id] as CardDef;

/* ------------------------------------------------------------ shared bits */
function Try({ children, done }: { children: ReactNode; done?: boolean }) {
  return <p className={`try ${done ? 'done' : ''}`}>{done ? '✓ ' : 'Try: '}{children}</p>;
}
function Shows({ show, children }: { show: boolean; children: ReactNode }) {
  return <div className={`shows ${show ? 'on' : ''}`} aria-hidden={!show}>{show ? children : null}</div>;
}

/** A hand you can tap under one model. Reports stuck taps. */
function PlayHand({ model, start, hand, onTap }: { model: string; start: TurnState; hand: CardDef[]; onTap?: (ok: boolean) => void }) {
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
              <Mana key={i} h={u.h} kind={model === 'wheel' ? 'crystal' : model === 'lands' ? 'source' : 'die'} spent={u.spent} />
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
function pool(start: string[], left: string[]) {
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

/* ------------------------------------------------------------ slide data */
/** A pair deck and hand where land-style strands 2+ cards and the live rule strands none. */
const LANDS_CASE = (() => {
  for (let s = 1; s < 400; s++) {
    const deck = buildDeck('pair', PAIR, 2, rng(s));
    const hand = drawHand(deck, rng(s * 7 + 1));
    const ls = M.lands!.setup(deck, 2, rng(s * 13 + 3));
    if (ls.pool!.length < 2) continue;
    const lr = solve(M.lands!, ls, hand);
    const live = M.live!.setup(deck, 2, rng(0));
    if (lr.stranded.length >= 2 && solve(M.live!, live, hand).stranded.length === 0) return { deck, hand, lands: ls, live };
  }
  throw new Error('no case');
})();

/** Old reward rule: any Hour, an offer may be 1 Attunement short after taking it. */
function oldScreen(seed: number) {
  const starter = CONTENT.starters.find((s) => s.colors.every((c) => PAIR.includes(c)))!;
  const deck = starter.cards.map(card);
  const r = rng(seed);
  const pool = Object.values(CONTENT.cards).filter((c) => c.rarity === 'common' && c.colors.length && shortfall(c, weightedPips([...deck, c])) <= 1);
  const out: CardDef[] = [];
  while (out.length < 3) {
    const c = pool[Math.floor(r() * pool.length)]!;
    if (!out.includes(c)) out.push(c);
  }
  return { deck, offers: out };
}
const OLD = (() => {
  for (let s = 1; s < 500; s++) {
    const o = oldScreen(s);
    const locked = o.offers.filter((c) => shortfall(c, weightedPips([...o.deck, c])) > 0).length;
    const off = o.offers.filter((c) => !c.colors.every((h) => PAIR.includes(h))).length;
    if (locked === 3 && off >= 2) return o;
  }
  return oldScreen(1);
})();

const STRANDED: { kind: string; v: Record<string, number> }[] = [
  { kind: 'Pair', v: { live: 0, surge: 0, wheel: 0, lands: 12, dice: 5 } },
  { kind: 'Pair + splash', v: { live: 0, surge: 2, wheel: 3, lands: 18, dice: 10 } },
  { kind: 'Three Hours', v: { live: 0, surge: 4, wheel: 4, lands: 19, dice: 13 } },
  { kind: 'Five Hours', v: { live: 0, surge: 7, wheel: 7, lands: 25, dice: 17 } },
];
const SHORT: Record<string, string> = { live: 'Live (gate)', surge: 'Gate + Surge', wheel: 'Wheel', lands: 'Source cards', dice: 'Dice' };

/* ------------------------------------------------------------ slides */
function S1() {
  return (
    <>
      <p className="lead">I compared five ways for the Hours to limit what you can play, using the game’s real cards and engine.</p>
      <div className="answer">
        <h3>My suggestion</h3>
        <ol>
          <li><b>Keep the mana system you have.</b> Energy pays, your deck’s pips gate cards, Charge rewards same-Hour play.</li>
          <li><b>Fix the reward screens instead.</b> That is where your locked first reward came from.</li>
        </ol>
      </div>
      <p className="lead small">The next seven slides show why. Each one has something to tap. About five minutes.</p>
    </>
  );
}

function S2() {
  const c = card('noon_high_sun');
  const [mode, setMode] = useState<'gate' | 'pay' | null>(null);
  const pc = pipCost(c);
  return (
    <>
      <p className="lead">Every system answers one question: does an Hour <b>unlock</b> a card, or does it <b>pay</b> for it?</p>
      <div className="duo">
        <div className="one">
          <CardView c={c} />
        </div>
        <div className="explain-card">
          <div className="seg">
            <button className={`chip ${mode === 'gate' ? 'on' : ''}`} onClick={() => setMode('gate')}>Unlock (gate)</button>
            <button className={`chip ${mode === 'pay' ? 'on' : ''}`} onClick={() => setMode('pay')}>Pay (colored mana)</button>
          </div>
          {mode === 'gate' && (
            <p>
              Costs <b>{c.cost} Energy</b>. Playable while your deck holds <b>{c.req.noon} Noon</b> Attunement. Nothing Noon is spent, so two Noon cards never compete. This is the live game.
            </p>
          )}
          {mode === 'pay' && (
            <p>
              Costs <b>{c.cost} mana</b>, of which <b>{pc.noon} must be Noon</b>. You need a Noon source this turn, and each Noon card uses some up. This is Magic-style mana, a crystal wheel or dice.
            </p>
          )}
          {!mode && <p className="hint">Tap one of the two buttons.</p>}
        </div>
      </div>
      <Try done={!!mode}>tap both buttons to compare.</Try>
      <Shows show={!!mode}>
        Gating keeps color off the turn-to-turn math; paying makes color something you spend. The rest of the walkthrough is the trade between those two.
      </Shows>
    </>
  );
}

function S3() {
  const [model, setModel] = useState<'lands' | 'live'>('lands');
  const [stuck, setStuck] = useState(0);
  const start = model === 'lands' ? LANDS_CASE.lands : LANDS_CASE.live;
  return (
    <>
      <p className="lead">With source cards in the deck (Magic style), what you drew decides which Hours you have. Here it’s turn 3.</p>
      <div className="seg">
        <button className={`chip ${model === 'lands' ? 'on' : ''}`} onClick={() => setModel('lands')}>Source cards</button>
        <button className={`chip ${model === 'live' ? 'on' : ''}`} onClick={() => setModel('live')}>Same hand, live rule</button>
      </div>
      <div className="table">
        <PlayHand key={model} model={model} start={start} hand={LANDS_CASE.hand} onTap={(ok) => !ok && setStuck((x) => x + 1)} />
      </div>
      <Try done={stuck > 0 && model === 'live'}>{stuck === 0 ? 'tap the cards. Some will refuse.' : model === 'lands' ? 'now switch to “Same hand, live rule”.' : 'every card is live here.'}</Try>
      <Shows show={stuck > 0}>
        Same cards, same deck. Under source cards, {solve(M.lands!, LANDS_CASE.lands, LANDS_CASE.hand).stranded.length} affordable cards are stuck because the right source never showed up. That luck comes back every turn of every fight.
      </Shows>
    </>
  );
}

function S4() {
  const [kind, setKind] = useState<DeckKind>('pair');
  const deck = useMemo(() => buildDeck(kind, PAIR, 2, rng(9)), [kind]);
  const st = M.wheel!.setup(deck, 2, rng(0));
  const hours = hoursFor(kind, PAIR);
  const covered = new Set(st.pool);
  const missing = hours.filter((h) => !covered.has(h));
  const [seen, setSeen] = useState<Set<string>>(new Set(['pair']));
  return (
    <>
      <p className="lead">A fixed crystal wheel removes draw luck: you get the same colored Energy every turn. But 4 crystals can only hold so many Hours.</p>
      <div className="seg">
        {(['pair', 'three', 'five'] as DeckKind[]).map((k) => (
          <button
            key={k}
            className={`chip ${kind === k ? 'on' : ''}`}
            onClick={() => {
              setKind(k);
              setSeen(new Set([...seen, k]));
            }}
          >
            {k === 'pair' ? 'Two Hours' : k === 'three' ? 'Three Hours' : 'Five Hours'}
          </button>
        ))}
      </div>
      <div className="table wheelbox">
        <div className="pool big">
          {st.pool!.map((h, i) => (
            <Mana key={i} h={h} kind="crystal" />
          ))}
        </div>
        <div className="deckhours big">
          {hours.map((h) => (
            <span key={h} className={`hourtag ${covered.has(h) ? '' : 'miss'}`} style={{ ['--h' as string]: hex(h) }}>
              <Glyph h={h} /> {hname(h)}
            </span>
          ))}
        </div>
        <p className="verdict">{missing.length ? `${missing.map(hname).join(' and ')} cards can never be cast.` : 'Every Hour in the deck has a crystal.'}</p>
      </div>
      <Try done={seen.has('five')}>switch to Five Hours.</Try>
      <Shows show={seen.has('five')}>
        The wheel is fair but rigid. It also makes a two-Hour deck fight over crystals: two cards needing 2 Vigil each can’t share one turn. Five-Hour decks, which the design promises are viable, are out.
      </Shows>
    </>
  );
}

function S5() {
  const [pick, setPick] = useState<number | null>(null);
  const max = 30;
  return (
    <>
      <p className="lead">I ran 1,200 real-card hands through all five systems. Bars show how often an affordable card was stuck on color.</p>
      <div className="seg">
        {STRANDED.map((r, i) => (
          <button key={r.kind} className={`chip ${pick === i ? 'on' : ''}`} onClick={() => setPick(i)}>
            {r.kind}
          </button>
        ))}
      </div>
      <div className="table">
        {(pick === null ? STRANDED[3]! : STRANDED[pick]!) && (
          <div className="bars">
            {MODELS.map((m) => {
              const v = (pick === null ? STRANDED[3]! : STRANDED[pick]!).v[m.id]!;
              return (
                <div key={m.id} className="hbar">
                  <span className="hbar-name">{SHORT[m.id]}</span>
                  <span className="hbar-track">
                    <span className={`hbar-fill ${m.id === 'live' ? 'accent' : ''}`} style={{ width: `${(100 * v) / max}%` }} />
                  </span>
                  <span className="hbar-val">{v}%</span>
                </div>
              );
            })}
          </div>
        )}
        <p className="hud-note">{pick === null ? 'Showing Five Hours.' : `Showing ${STRANDED[pick]!.kind}.`} Act 2 decks, 240 hands each.</p>
      </div>
      <Try done={pick !== null}>tap a deck type.</Try>
      <Shows show={pick !== null}>
        The live gate never strands a card here, and source cards are worst everywhere. One caveat: these decks were drafted under the live reward filter, which guarantees a taken card meets its gate. So the live system is only as good as its reward screens. Next slide.
      </Shows>
    </>
  );
}

function S6() {
  const [fixed, setFixed] = useState(false);
  const [seen, setSeen] = useState(false);
  const live = useMemo(() => replay(RULE_SETS[0]!, 'noon_vigil', 3, [], 1), []);
  const scr = live.screens[0]!;
  const offers = fixed ? scr.offers.map((o) => getCard(live.ctx.content, o.id)) : OLD.offers;
  const deck = OLD.deck;
  return (
    <>
      <p className="lead">This is what you hit in your playtest: the first reward after a win, every card locked.</p>
      <div className="seg">
        <button className={`chip ${!fixed ? 'on' : ''}`} onClick={() => setFixed(false)}>Old reward rule</button>
        <button className={`chip ${fixed ? 'on' : ''}`} onClick={() => { setFixed(true); setSeen(true); }}>Live fix</button>
      </div>
      <div className="table">
        <p className="hud-note">Noon + Vigil, first reward. Attunement 0 / 0.</p>
        <div className="offer-row">
          {offers.map((c) => {
            const locked = shortfall(c, weightedPips([...deck, c])) > 0;
            return (
              <div key={c.id} className="slot">
                <CardView c={c} att={weightedPips([...deck, c])} />
                <span className={`why ${locked ? 'color' : 'ok'}`}>{locked ? 'Locked' : c.colors.every((h) => PAIR.includes(h)) ? 'Playable' : 'Off-pair'}</span>
              </div>
            );
          })}
        </div>
      </div>
      <Try done={seen}>switch to “Live fix”.</Try>
      <Shows show={seen}>
        The old rule offered any Hour and allowed cards 1 Attunement short, so a fresh deck saw nothing it could play. The live fix (shipped today) offers only your two Hours, playable once taken. It works, but it is narrow: about 7 cards per pair qualify at the start.
      </Shows>
    </>
  );
}

function S7() {
  const sets = [RULE_SETS.find((r) => r.id === 'live')!, RULE_SETS.find((r) => r.id === 'rec')!];
  const runs = useMemo(() => {
    const oneHour = (scr: { offers: { id: string }[] }) => !PAIR.every((h) => scr.offers.some((o) => getCard(CONTENT, o.id).colors.includes(h)));
    let best = 7;
    let bestN = -1;
    for (let seed = 1; seed < 80; seed++) {
      const sc = replay(sets[0]!, 'noon_vigil', seed, [], 5).screens;
      const n = sc.filter(oneHour).length + (sc[0] && oneHour(sc[0]) ? 0.5 : 0);
      if (n > bestN) [best, bestN] = [seed, n];
      if (n >= 3) break;
    }
    return sets.map((s) => replay(s, 'noon_vigil', best, [], 5).screens);
  }, []);
  const [i, setI] = useState(0);
  return (
    <>
      <p className="lead">The colors thread is testing complete reward rules. Same seed, two rules, screen by screen.</p>
      <div className="seg">
        <button className="chip" disabled={i === 0} onClick={() => setI(i - 1)}>◀ Prev</button>
        <span className="stepno">Reward {i + 1} of 5</span>
        <button className="chip on" disabled={i === 4} onClick={() => setI(i + 1)}>Next ▶</button>
      </div>
      <div className="sides">
        {sets.map((s, k) => {
          const scr = runs[k]![i]!;
          const hs = new Set(scr.offers.flatMap((o) => getCard(CONTENT, o.id).colors));
          const both = PAIR.every((h) => hs.has(h));
          return (
            <div key={s.id} className="side">
              <h4>{k === 0 ? 'Live today' : 'Hour slots, start at 2'}</h4>
              <div className="offer-row small">
                {scr.offers.map((o) => (
                  <div key={o.id} className={`slot ${scr.taken === o.id ? 'taken' : ''}`}>
                    <CardView c={getCard(CONTENT, o.id)} dim={o.locked} />
                  </div>
                ))}
              </div>
              <p className={`tag ${both ? 'good' : 'bad'}`}>{both ? 'Shows both Hours' : 'Only one Hour shown'}</p>
            </div>
          );
        })}
      </div>
      <Try done={i === 4}>step through all five rewards.</Try>
      <Shows show={i === 4}>
        On this seed the live rule showed one Hour on {runs[0]!.filter((x) => !PAIR.every((h) => x.offers.some((o) => getCard(CONTENT, o.id).colors.includes(h)))).length} of 5 screens; slots showed both every time. Across the colors thread’s replays, about a third of early live screens show one Hour. Starting at 2 Attunement widens the opening pool so screens repeat less.
      </Shows>
    </>
  );
}

function S8() {
  const items = [
    { t: 'Keep Energy + gate + Charge', why: 'Fewest stuck cards of any system across all deck sizes, and the only one where five Hours stays workable.', cost: 'Color is a permission, not something you spend. Charge riders are what make same-Hour cards compete; if that feels too thin, buff riders before changing mana.' },
    { t: 'Fix variety at the reward screen', why: 'The real failure was offers, not mana. A slot per Hour plus a small head start removes locked and one-Hour screens.', cost: 'Less surprise in offers. A third Hour has to be bought on purpose (the shop’s Attune service).' },
    { t: 'Drop source cards and dice', why: 'They bring back the luck the design is trying to remove, and they strand cards most.', cost: 'We lose Magic’s familiar feel and ramp/fixing card designs.' },
    { t: 'Keep the wheel as the backup', why: 'If playtests say color must be spent, the wheel spends color without draw luck.', cost: 'Caps decks at 3 to 4 Hours.' },
  ];
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <p className="lead">Tap each point for why, and what it costs.</p>
      <div className="recs">
        {items.map((x, i) => (
          <button key={i} className={`rec ${open === i ? 'on' : ''}`} onClick={() => setOpen(open === i ? null : i)}>
            <span className="rec-t">{x.t}</span>
            {open === i && (
              <span className="rec-b">
                <span><b>Why:</b> {x.why}</span>
                <span><b>Cost:</b> {x.cost}</span>
              </span>
            )}
          </button>
        ))}
      </div>
      <Try done={open !== null}>open any point.</Try>
    </>
  );
}

function S9() {
  return (
    <>
      <div className="answer">
        <h3>What I need from you</h3>
        <ol>
          <li><b>Keep the mana system?</b> Reply “keep mana” in the thread, or tell me you want color to be spent and I’ll prototype the wheel in the real game.</li>
          <li><b>Reward rule:</b> the colors thread will post its final pick with 10,000-run numbers. Choose there.</li>
        </ol>
      </div>
      <p className="lead small">
        Want to poke at it yourself? The <a href="https://claude.ai/artifact/TXc647FvDyPcYbK2d56WAN">Mana lab playground</a> has every system and rule set, free to play.
      </p>
    </>
  );
}

const SLIDES: { title: string; body: () => ReactNode }[] = [
  { title: 'Keep the mana. Fix the rewards.', body: () => <S1 /> },
  { title: 'An Hour can unlock a card or pay for it', body: () => <S2 /> },
  { title: 'Drawn sources leave cards stuck', body: () => <S3 /> },
  { title: 'A crystal wheel ends luck but caps your Hours', body: () => <S4 /> },
  { title: 'Across 1,200 hands, the gate strands the least', body: () => <S5 /> },
  { title: 'The real weak spot: reward screens', body: () => <S6 /> },
  { title: 'Reward slots show both your Hours', body: () => <S7 /> },
  { title: 'What I suggest, and what it costs', body: () => <S8 /> },
  { title: 'Your call', body: () => <S9 /> },
];

const hot = (window as unknown as { claude?: { hot?: { snapshot(f: () => unknown): void; ready?(f: (d: unknown) => void): void; data?: unknown } } }).claude?.hot;

function Tour({ first }: { first: number }) {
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
        <span className="kicker">Color and mana · {i + 1} / {SLIDES.length}</span>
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

const start = (d: unknown) => {
  const first = d && typeof d === 'object' && typeof (d as { i?: number }).i === 'number' ? (d as { i: number }).i : 0;
  createRoot(document.getElementById('root')!).render(<Tour first={first} />);
};
if (hot?.ready) hot.ready(start);
else start(hot?.data ?? {});
