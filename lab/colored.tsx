/**
 * Guided walkthrough: colored (MTG-style) mana. Four ways to make an Hour a cost,
 * what each does to a real hand, and the version worth a playable test.
 */
import '../src/ui/styles.css';
import '../src/ui/noir.css';
import './lab.css';
import './tour.css';
import { useEffect, useMemo, useState } from 'react';
import type { CardDef } from '../src/engine/types.js';
import { CardView } from '../src/ui/components/Card.js';
import { buildDeck, drawHand, type DeckKind } from './decks.js';
import { MODELS, pipCost, rng, solve, type TurnState } from './models.js';
import { mountDeck, PlayHand, Shows, Try, type Slide } from './slides.js';
import { Glyph, hex, hname, Mana } from './ui.js';

const M = Object.fromEntries(MODELS.map((m) => [m.id, m]));
const PAIR: [string, string] = ['noon', 'vigil'];

/** Find a deck + hand where `test` holds. */
function findCase(kind: DeckKind, test: (deck: CardDef[], hand: CardDef[]) => boolean, from = 1) {
  for (let s = from; s < from + 600; s++) {
    const deck = buildDeck(kind, PAIR, 2, rng(s));
    const hand = drawHand(deck, rng(s * 7 + 1));
    if (test(deck, hand)) return { deck, hand, seed: s };
  }
  const deck = buildDeck(kind, PAIR, 2, rng(1));
  return { deck, hand: drawHand(deck, rng(8)), seed: 1 };
}
const st = (id: string, deck: CardDef[], seed = 0) => M[id]!.setup(deck, 2, rng(seed));

const CAP = findCase('pair', (d, h) => {
  const w = solve(M.wheel!, st('wheel', d), h);
  const f = solve(M.wheel2!, st('wheel2', d), h);
  return w.stranded.length === 0 && w.spent < w.ideal && f.spent === f.ideal && w.ideal >= 4;
});
const FIVE = findCase('five', (d, h) => solve(M.wheel!, st('wheel', d), h).stranded.length >= 2 && solve(M.wheel2!, st('wheel2', d), h).stranded.length === 0);
const PAIR_DECK = buildDeck('pair', PAIR, 2, rng(21));

/* ------------------------------------------------------------ slides */
function S1() {
  return (
    <>
      <p className="lead">Colored mana makes an Hour something you <b>spend</b>, like Magic’s colored mana. I tested four ways to do it with the game’s real cards.</p>
      <div className="answer">
        <h3>My finding</h3>
        <ol>
          <li><b>Source cards (the Magic way) and dice bring luck back</b> into every fight.</li>
          <li><b>A crystal wheel removes the luck</b> but caps how many Hours a deck can use.</li>
          <li><b>The wheel plus one rule fixes the cap:</b> pay any missing colored pip with 2 crystals of any Hour. This is the colored version worth playing, so I’m building it into the game for you to try.</li>
        </ol>
      </div>
      <p className="lead small">Eight slides, each with something to tap.</p>
    </>
  );
}

/** Re-deal a model's mana on the same hand and tally stuck cards. */
function Redeal({ model, label }: { model: 'lands' | 'dice'; label: string }) {
  const hand = useMemo(() => drawHand(PAIR_DECK, rng(77)), []);
  const [n, setN] = useState(0);
  const start = useMemo(() => st(model, PAIR_DECK, 500 + n), [model, n]);
  const [tally, setTally] = useState<number[]>([]);
  const stuck = solve(M[model]!, start, hand).stranded.length;
  useEffect(() => setTally((t) => [...t, stuck]), [n]);
  return (
    <>
      <div className="table">
        <PlayHand key={n} model={model} start={start} hand={hand} />
        <div className="actions">
          <button className="btn primary" onClick={() => setN(n + 1)}>
            {label}
          </button>
        </div>
        <div className="tally" aria-label="Stuck cards per deal">
          {tally.map((t, i) => (
            <span key={i} className={`tal ${t ? 'bad' : 'good'}`}>{t ? `${t} stuck` : 'all live'}</span>
          ))}
        </div>
      </div>
      <Try done={tally.length >= 5}>{tally.length >= 5 ? 'enough deals.' : `tap “${label}” ${5 - tally.length + 1 > 0 ? 'a few times' : ''}. Same hand each time.`}</Try>
      <Shows show={tally.length >= 5}>
        Same five cards, only the mana changed. {tally.filter((t) => t > 0).length} of {tally.length} deals left a card you could afford stuck on color. That swing happens every turn of every fight.
      </Shows>
    </>
  );
}
function S2() {
  return (
    <>
      <p className="lead">Sources are cards in your deck, 4 in every 10. You play one per turn and each makes 1 mana of its Hour. Shown at turn 3.</p>
      <Redeal model="lands" label="Draw again" />
    </>
  );
}
function S3() {
  return (
    <>
      <p className="lead">Each turn you roll one die per Energy, with faces matching your deck’s Hours.</p>
      <Redeal model="dice" label="Roll again" />
    </>
  );
}

function S4() {
  const [tapped, setTapped] = useState(0);
  return (
    <>
      <p className="lead">The wheel gives the same colored crystals every turn: no luck. Now color is a real resource. Cards of the same Hour fight over the same crystals.</p>
      <div className="table">
        <PlayHand model="wheel" start={st('wheel', CAP.deck)} hand={CAP.hand} onTap={() => setTapped((x) => x + 1)} />
      </div>
      <Try done={tapped >= 3}>play cards until you run out of the right crystals.</Try>
      <Shows show={tapped >= 3}>
        No card is dead, but the order you play in matters, because each card eats crystals another card wanted. Best line here: {solve(M.wheel!, st('wheel', CAP.deck), CAP.hand).spent} of {solve(M.wheel!, st('wheel', CAP.deck), CAP.hand).ideal} crystals usable. This is the turn-to-turn color tension the live system lacks.
      </Shows>
    </>
  );
}

function S5() {
  const [kind, setKind] = useState<DeckKind>('pair');
  const deck = useMemo(() => buildDeck(kind, PAIR, 2, rng(9)), [kind]);
  const s = st('wheel', deck);
  const hours = [...new Set(deck.flatMap((c) => c.colors))];
  const covered = new Set(s.pool);
  const [seen, setSeen] = useState(false);
  return (
    <>
      <p className="lead">The catch: 4 crystals can only hold 4 Hours, and usually fewer once your main Hour takes two.</p>
      <div className="seg">
        {(['pair', 'three', 'five'] as DeckKind[]).map((k) => (
          <button key={k} className={`chip ${kind === k ? 'on' : ''}`} onClick={() => { setKind(k); if (k === 'five') setSeen(true); }}>
            {k === 'pair' ? 'Two Hours' : k === 'three' ? 'Three Hours' : 'Five Hours'}
          </button>
        ))}
      </div>
      <div className="table wheelbox">
        <div className="pool big">{s.pool!.map((h, i) => <Mana key={i} h={h} kind="crystal" />)}</div>
        <div className="deckhours big">
          {hours.map((h) => (
            <span key={h} className={`hourtag ${covered.has(h) ? '' : 'miss'}`} style={{ ['--h' as string]: hex(h) }}>
              <Glyph h={h} /> {hname(h)}
            </span>
          ))}
        </div>
      </div>
      <Try done={seen}>switch to Five Hours.</Try>
      <Shows show={seen}>A pure wheel can’t pay for an Hour it has no crystal for. Five-Hour decks, which the design promises, are out.</Shows>
    </>
  );
}

function S6() {
  const [model, setModel] = useState<'wheel' | 'wheel2'>('wheel');
  const [seen, setSeen] = useState(false);
  return (
    <>
      <p className="lead">One rule fixes it: a colored pip you lack can be paid with <b>2 crystals of any Hour</b>. Here is a five-Hour hand.</p>
      <div className="seg">
        <button className={`chip ${model === 'wheel' ? 'on' : ''}`} onClick={() => setModel('wheel')}>Plain wheel</button>
        <button className={`chip ${model === 'wheel2' ? 'on' : ''}`} onClick={() => { setModel('wheel2'); setSeen(true); }}>Wheel + 2-for-1</button>
      </div>
      <div className="table">
        <PlayHand key={model} model={model} start={st(model, FIVE.deck)} hand={FIVE.hand} />
      </div>
      <Try done={seen}>switch to “Wheel + 2-for-1” and play the cards that were stuck.</Try>
      <Shows show={seen}>
        Off-color cards are now expensive instead of dead. Color is still spent every turn, and staying in your Hours is still cheaper, so focus is rewarded without punishing a wide deck.
      </Shows>
    </>
  );
}

function S7() {
  const hand = useMemo(() => drawHand(PAIR_DECK, rng(31)), []);
  const [pitched, setPitched] = useState<number[]>([]);
  const [cast, setCast] = useState<number[]>([]);
  const pool0 = pitched.map((i) => hand[i]!.colors[0] ?? 'noon');
  const spent: string[] = [];
  for (const i of cast) for (const [h, n] of Object.entries(pipCost(hand[i]!))) for (let k = 0; k < (n ?? 0); k++) spent.push(h);
  const genericSpent = cast.reduce((a, i) => a + hand[i]!.cost, 0);
  const left = pool0.length - genericSpent;
  const can = (c: CardDef) => {
    if (c.cost > left) return false;
    const rest = [...pool0];
    for (const h of spent) rest.splice(rest.indexOf(h), 1);
    return Object.entries(pipCost(c)).every(([h, n]) => rest.filter((x) => x === h).length >= (n ?? 0));
  };
  const done = cast.length >= 1;
  return (
    <>
      <p className="lead">Any card can be thrown away for 1 mana of its Hour. No source cards, no luck about colors, but you pay in cards.</p>
      <div className="table">
        <p className="hud-note">Mana from pitched cards: {left} left</p>
        <div className="hand-row">
          {hand.map((c, i) => {
            const used = pitched.includes(i) || cast.includes(i);
            return (
              <div key={i} className={`slot ${used ? 'played' : ''}`}>
                <CardView c={c} />
                {!used && (
                  <span className="pitchbtns">
                    <button className="btn small" onClick={() => setPitched([...pitched, i])}>Pitch</button>
                    <button className="btn small primary" disabled={!can(c)} onClick={() => setCast([...cast, i])}>Cast</button>
                  </span>
                )}
                {used && <span className="why">{pitched.includes(i) ? 'Pitched' : 'Cast'}</span>}
              </div>
            );
          })}
        </div>
        <p className="verdict">Cast {cast.length}, pitched {pitched.length}.</p>
      </div>
      <Try done={done}>pitch two cards, then cast one.</Try>
      <Shows show={done}>
        Colors almost never block you, but half your hand becomes fuel. Every card needs a second job and costs are rebalanced around it. That rewrites the whole card pool, so I set it aside.
      </Shows>
    </>
  );
}

const IDS = ['lands', 'dice', 'wheel', 'wheel2', 'live'] as const;
const NAMES: Record<string, string> = { lands: 'Source cards', dice: 'Dice', wheel: 'Plain wheel', wheel2: 'Wheel + 2-for-1', live: 'Live gate (today)' };
function S8() {
  const [kind, setKind] = useState<DeckKind>('pair');
  const res = useMemo(() => {
    const out: Record<string, number> = {};
    const N = 90;
    for (const id of IDS) {
      let stuck = 0;
      let afford = 0;
      for (let i = 0; i < N; i++) {
        const d = buildDeck(kind, PAIR, 2, rng(3000 + i));
        const h = drawHand(d, rng(i * 7 + 1));
        const s: TurnState = st(id, d, i * 13 + 2);
        const r = solve(M[id]!, s, h);
        const budget = s.pool ? s.pool.length : s.energy;
        stuck += r.stranded.length;
        afford += h.filter((c) => c.cost <= budget).length;
      }
      out[id] = afford ? Math.round((100 * stuck) / afford) : 0;
    }
    return out;
  }, [kind]);
  const [seen, setSeen] = useState(false);
  return (
    <>
      <p className="lead">Side by side on fresh hands, worked out live on your phone: how often an affordable card is stuck on color.</p>
      <div className="seg">
        {(['pair', 'three', 'five'] as DeckKind[]).map((k) => (
          <button key={k} className={`chip ${kind === k ? 'on' : ''}`} onClick={() => { setKind(k); setSeen(true); }}>
            {k === 'pair' ? 'Two Hours' : k === 'three' ? 'Three Hours' : 'Five Hours'}
          </button>
        ))}
      </div>
      <div className="table bars">
        {IDS.map((id) => (
          <div key={id} className="hbar">
            <span className="hbar-name">{NAMES[id]}</span>
            <span className="hbar-track"><span className={`hbar-fill ${id === 'wheel2' ? 'accent' : ''}`} style={{ width: `${(100 * res[id]!) / 40}%` }} /></span>
            <span className="hbar-val">{res[id]}%</span>
          </div>
        ))}
        <p className="hud-note">90 hands per bar, act 2 decks.</p>
      </div>
      <Try done={seen}>compare Two, Three and Five Hours.</Try>
      <Shows show={seen}>
        Among colored systems, the wheel with 2-for-1 keeps cards live like the gate does, while still making color something you spend. Its cost is in tempo: an off-color card takes more of your turn.
      </Shows>
    </>
  );
}

function S9() {
  return (
    <>
      <div className="answer">
        <h3>What I’m building now</h3>
        <ol>
          <li><b>The wheel + 2-for-1 as a switch in the real game.</b> Crystals follow your deck’s Hours, and colored pips appear on cards.</li>
          <li><b>A preview link</b> so you can play the same run under both systems. The live game stays as it is until you choose.</li>
        </ol>
      </div>
      <div className="answer quiet">
        <h3>What to watch for when you play</h3>
        <ol>
          <li>Does choosing which card gets which crystal feel like a good decision, or like bookkeeping?</li>
          <li>Do off-color cards at double cost feel fair?</li>
          <li>Does your deck still feel like two Hours?</li>
        </ol>
      </div>
    </>
  );
}

const SLIDES: Slide[] = [
  { title: 'Spending an Hour: what I found', body: () => <S1 /> },
  { title: 'Source cards: luck every turn', body: () => <S2 /> },
  { title: 'Dice: a new roll, a new problem', body: () => <S3 /> },
  { title: 'A crystal wheel: no luck, real choices', body: () => <S4 /> },
  { title: 'The wheel caps your Hours', body: () => <S5 /> },
  { title: 'The fix: pay a missing pip with 2', body: () => <S6 /> },
  { title: 'Pitch: every card is fuel', body: () => <S7 /> },
  { title: 'All of them on the same hands', body: () => <S8 /> },
  { title: 'Next: play it', body: () => <S9 /> },
];
mountDeck(SLIDES, 'Colored mana');
