/** Non-combat screens: title, pair choice, rewards, Peddler, Hearth, Wayside, end. */
import { useState } from 'react';
import { attunementNow, ECONOMY, removePrice, type RunState } from '../../engine/run.js';
import type { CardDef } from '../../engine/types.js';
import { sfx } from '../audio.js';
import { Backdrop, Lamplighter } from '../components/Backdrop.js';
import { CardView } from '../components/Card.js';
import { CoinIcon, HeartIcon, HourGlyph } from '../components/Icons.js';
import { Sheet } from '../components/Sheet.js';
import { ACT_NAMES, card, colorHex, ctx, deckListing, NODE_LABEL, PAIR_NAMES } from '../game.js';
import { cardKeywords, KEYWORDS } from '../text.js';

// ---------------------------------------------------------------------------

export function Title({ hasSave, onContinue, onNew }: { hasSave: boolean; onContinue: () => void; onNew: () => void }) {
  return (
    <div className="screen title-screen">
      <Backdrop act={3} />
      <div className="title-content">
        <div className="title-lantern">
          <Lamplighter glow="#F5C451" />
        </div>
        <h1>Lamplighter</h1>
        <p className="tagline">The sun stopped rising. Carry the five lights up the Gnomon.</p>
        <div className="hour-ring">
          {ctx.content.colors.map((c, i) => (
            <span key={c.id} className="hour-dot" style={{ ['--hc' as string]: c.hex, ['--i' as string]: i }}>
              <HourGlyph hour={c.id} size={18} color={c.hex} />
            </span>
          ))}
        </div>
        <div className="title-buttons">
          {hasSave && (
            <button className="btn play wide" onClick={onContinue}>
              Continue climb
            </button>
          )}
          <button className={`btn wide ${hasSave ? '' : 'play'}`} onClick={onNew}>
            New climb
          </button>
        </div>
        <p className="fineprint">Prototype · progress saves after every step</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

export function PairSelect({ onStart, onBack }: { onStart: (starterId: string) => void; onBack: () => void }) {
  const [picked, setPicked] = useState<string[]>(['dawn', 'vigil']);
  const order = ctx.content.colors.map((c) => c.id);
  const toggle = (id: string) => {
    sfx.charge(id);
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 2 ? [p[1] as string, id] : [...p, id]));
  };
  const pair = picked.length === 2 ? [...picked].sort((a, b) => order.indexOf(a) - order.indexOf(b)) : null;
  const starterId = pair ? `${pair[0]}_${pair[1]}` : null;
  const starter = ctx.content.starters.find((s) => s.id === starterId);
  const sig = starter ? card(starter.cards[starter.cards.length - 1] as string) : null;
  const random = () => {
    const ids = [...order].sort(() => Math.random() - 0.5);
    setPicked([ids[0] as string, ids[1] as string]);
    sfx.tap();
  };
  return (
    <div className="screen pair-screen">
      <div className="screen-head">
        <button className="btn ghost" onClick={onBack}>
          ‹ Back
        </button>
        <h2>Choose two lights</h2>
        <button className="btn ghost" onClick={random}>
          Random
        </button>
      </div>
      <div className="hour-picks">
        {ctx.content.colors.map((c) => (
          <button key={c.id} className={`hour-pick ${picked.includes(c.id) ? 'on' : ''}`} style={{ ['--hc' as string]: c.hex }} onClick={() => toggle(c.id)}>
            <span className="hp-glyph">
              <HourGlyph hour={c.id} size={28} color={picked.includes(c.id) ? '#0b1024' : c.hex} />
            </span>
            <span className="hp-name">{c.name}</span>
          </button>
        ))}
      </div>
      <div className="pair-detail">
        {picked.map((id) => {
          const c = ctx.content.colors.find((x) => x.id === id)!;
          return (
            <div key={id} className="hour-card" style={{ ['--hc' as string]: c.hex }}>
              <h3>
                <HourGlyph hour={id} size={16} color={c.hex} /> {c.name}
              </h3>
              <p>{c.fantasy}</p>
              <div className="owns">
                {c.owns.map((o) => (
                  <span key={o} className="chip">
                    {o}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
        {picked.length < 2 && <p className="hint">Pick {2 - picked.length} more.</p>}
      </div>
      {sig && starterId && (
        <div className="pair-sig">
          <div className="pair-sig-text">
            <div className="eyebrow">Your pair</div>
            <h3>{PAIR_NAMES[starterId]}</h3>
            <p>Starts with 5 attacks, 4 Blocks and their signature card.</p>
          </div>
          <div className="pair-sig-card">
            <CardView c={sig} />
          </div>
        </div>
      )}
      <div className="screen-foot">
        <button className="btn play wide" disabled={!starterId} onClick={() => starterId && onStart(starterId)}>
          Begin the climb
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function CardPick({ c, att, onClose, action }: { c: CardDef; att?: Record<string, number | undefined>; onClose: () => void; action: React.ReactNode }) {
  return (
    <Sheet title={c.name} onClose={onClose}>
      <div className="card-focus">
        <CardView c={c} att={att} className="big" />
        <div className="kw-list">
          {cardKeywords(c).map((k) => (
            <p key={k}>
              <b>{k}:</b> {KEYWORDS[k]}
            </p>
          ))}
        </div>
      </div>
      {action}
    </Sheet>
  );
}

export function Reward({ run, gold, onPick }: { run: RunState; gold: number; onPick: (id: string | null) => void }) {
  const [focus, setFocus] = useState<string | null>(null);
  const att = attunementNow(run, ctx);
  return (
    <div className="screen reward-screen">
      <Backdrop act={run.act} />
      <div className="reward-content">
        <h2 className="victory">Victory</h2>
        {gold > 0 && (
          <div className="gold-gain">
            <CoinIcon size={18} /> +{gold}
          </div>
        )}
        <p className="hint">Add a card to your deck</p>
        <div className="reward-cards">
          {run.rewardCards.map((id, i) => (
            <button key={id} className="reward-card" style={{ ['--i' as string]: i }} onClick={() => (sfx.tap(), setFocus(id))}>
              <CardView c={card(id)} att={attunementAfter(run, id)} />
            </button>
          ))}
        </div>
        <button className="btn ghost wide" onClick={() => onPick(null)}>
          Skip
        </button>
        <AttunementRow att={att} colors={run.colors} />
      </div>
      {focus && (
        <CardPick
          c={card(focus)}
          att={attunementAfter(run, focus)}
          onClose={() => setFocus(null)}
          action={
            <button className="btn play wide" onClick={() => onPick(focus)}>
              Take {card(focus).name}
            </button>
          }
        />
      )}
    </div>
  );
}

function attunementAfter(run: RunState, id: string) {
  return attunementNow(run, ctx, [...run.deck, id]);
}

export function AttunementRow({ att, colors }: { att: Record<string, number | undefined>; colors: string[] }) {
  const ids = ctx.content.colors.map((c) => c.id).filter((c) => colors.includes(c) || (att[c] ?? 0) > 0);
  return (
    <div className="att-row" title="Attunement">
      <span className="att-label">Attunement</span>
      {ids.map((c) => (
        <span key={c} className="att-chip" style={{ ['--hc' as string]: colorHex(c) }}>
          <HourGlyph hour={c} size={12} color={colorHex(c)} />
          {att[c] ?? 0}
        </span>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------

export function Shop({ run, onBuy, onRemove, onLeave }: { run: RunState; onBuy: (i: number) => void; onRemove: (deckIndex: number) => void; onLeave: () => void }) {
  const [focus, setFocus] = useState<number | null>(null);
  const [removing, setRemoving] = useState(false);
  const price = removePrice(run);
  const o = focus !== null ? run.shop[focus] : null;
  return (
    <div className="screen shop-screen">
      <Backdrop act={run.act} />
      <div className="shop-content">
        <h2>The Peddler</h2>
        <p className="flavor">“Lights for sale. Some burn colors you can't hold yet. That's the gamble.”</p>
        <div className="shop-grid">
          {run.shop.map((s, i) => (
            <button key={i} className={`shop-item ${s.sold ? 'sold' : ''} ${s.price > run.gold ? 'pricey' : ''}`} disabled={s.sold} onClick={() => (sfx.tap(), setFocus(i))}>
              <CardView c={card(s.cardId)} att={attunementAfter(run, s.cardId)} />
              <span className="price">
                {s.sold ? (
                  'Sold'
                ) : (
                  <>
                    <CoinIcon size={13} />
                    {s.price}
                  </>
                )}
              </span>
            </button>
          ))}
        </div>
        <div className="shop-actions">
          <button className="btn" disabled={price > run.gold} onClick={() => setRemoving(true)}>
            Burn a card <CoinIcon size={13} />
            {price}
          </button>
          <button className="btn play" onClick={onLeave}>
            Move on
          </button>
        </div>
      </div>
      {o && focus !== null && (
        <CardPick
          c={card(o.cardId)}
          att={attunementAfter(run, o.cardId)}
          onClose={() => setFocus(null)}
          action={
            <button
              className="btn play wide"
              disabled={o.price > run.gold}
              onClick={() => {
                sfx.coin();
                onBuy(focus);
                setFocus(null);
              }}
            >
              {o.price > run.gold ? 'Not enough gold' : `Buy for ${o.price}`}
            </button>
          }
        />
      )}
      {removing && (
        <DeckSheet
          run={run}
          title="Burn a card"
          subtitle={`Removes it from your deck for ${price} gold.`}
          onClose={() => setRemoving(false)}
          onPick={(idx) => {
            sfx.coin();
            onRemove(idx);
            setRemoving(false);
          }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

export function Rest({ run, onRest }: { run: RunState; onRest: () => void }) {
  const heal = Math.min(run.maxHp - run.hp, Math.round(run.maxHp * ECONOMY.restHealPct));
  return (
    <div className="screen rest-screen">
      <Backdrop act={run.act} />
      <div className="center-content">
        <div className="hearth">
          <svg viewBox="0 0 120 100" aria-hidden="true">
            <ellipse cx="60" cy="88" rx="44" ry="8" fill="#000" opacity="0.4" />
            <g className="fire">
              <path d="M60 18 C46 40 40 52 44 68 C48 82 72 82 76 68 C80 52 74 40 60 18Z" fill="#D9553B" />
              <path d="M60 36 C52 50 50 58 52 68 C55 78 65 78 68 68 C70 58 68 50 60 36Z" fill="#F5C451" />
              <path d="M60 52 C56 60 56 66 58 72 C60 76 62 74 63 70 C64 64 63 58 60 52Z" fill="#fff6d8" />
            </g>
            <g fill="#0b1024">
              <rect x="30" y="78" width="60" height="7" rx="3" transform="rotate(-8 60 81)" />
              <rect x="30" y="78" width="60" height="7" rx="3" transform="rotate(8 60 81)" />
            </g>
          </svg>
        </div>
        <h2>The Hearth</h2>
        <p className="flavor">A banked fire someone kept alive. Sit, and let the lantern rest.</p>
        <button
          className="btn play wide"
          onClick={() => {
            sfx.heal();
            onRest();
          }}
        >
          <HeartIcon size={16} color="#ff8a8a" /> Rest (+{heal} HP)
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

export function Wayside({ run, onGold, onRemove }: { run: RunState; onGold: () => void; onRemove: (idx: number) => void }) {
  const [removing, setRemoving] = useState(false);
  return (
    <div className="screen event-screen">
      <Backdrop act={run.act} />
      <div className="center-content">
        <div className="eyebrow">Wayside</div>
        <h2>The Ash Shrine</h2>
        <p className="flavor">
          A roadside shrine, cold for years. A bowl of old coins sits on the altar, and the offering slot still smells of smoke. Leave something to burn, or take what
          was left.
        </p>
        <button
          className="btn wide"
          onClick={() => {
            sfx.coin();
            onGold();
          }}
        >
          <CoinIcon size={14} /> Take the coins (+{ECONOMY.eventGold})
        </button>
        <button className="btn wide" onClick={() => setRemoving(true)}>
          Burn a card in the slot
        </button>
      </div>
      {removing && (
        <DeckSheet
          run={run}
          title="Burn a card"
          subtitle="It leaves your deck for good."
          onClose={() => setRemoving(false)}
          onPick={(idx) => {
            sfx.heal();
            onRemove(idx);
          }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

export function DeckSheet({
  run,
  title = 'Your deck',
  subtitle,
  onClose,
  onPick,
}: {
  run: RunState;
  title?: string;
  subtitle?: string;
  onClose: () => void;
  onPick?: (deckIndex: number) => void;
}) {
  const att = attunementNow(run, ctx);
  return (
    <Sheet title={`${title} (${run.deck.length})`} subtitle={subtitle} onClose={onClose}>
      <AttunementRow att={att} colors={run.colors} />
      <div className="card-grid">
        {deckListing(run.deck).map(({ id, count }) => (
          <button key={id} className={`grid-card ${onPick ? 'pickable' : ''}`} onClick={() => onPick?.(run.deck.indexOf(id))} disabled={!onPick}>
            <CardView c={card(id)} att={att} />
            {count > 1 && <span className="count">×{count}</span>}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

export function PathSheet({ run, onClose }: { run: RunState; onClose: () => void }) {
  return (
    <Sheet title={`Act ${run.act}: ${ACT_NAMES[run.act - 1]}`} subtitle="The path ahead. A branching map comes later." onClose={onClose}>
      <div className="path">
        {run.nodes.map((n, i) => (
          <div key={i} className={`path-node ${n} ${i < run.nodeIndex ? 'done' : i === run.nodeIndex ? 'here' : ''}`}>
            <span className="pn-dot" />
            <span className="pn-label">{NODE_LABEL[n]}</span>
          </div>
        ))}
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------

export function EndScreen({ run, onNew }: { run: RunState; onNew: () => void }) {
  const won = run.phase === 'won';
  const st = run.stats;
  return (
    <div className="screen end-screen">
      <Backdrop act={run.act} />
      <div className="center-content">
        <h2 className={won ? 'victory' : 'defeat'}>{won ? 'The sun rises' : 'The lantern goes out'}</h2>
        <p className="flavor">
          {won
            ? 'At the top of the Gnomon the five lights catch, and the long night ends.'
            : `You fell in ${ACT_NAMES[run.act - 1]}, act ${run.act}, at step ${run.nodeIndex + 1} of ${run.nodes.length}.`}
        </p>
        <div className="stats">
          <div>
            <b>{st.combatsWon}</b> fights won
          </div>
          <div>
            <b>{st.elitesWon}</b> Dreads
          </div>
          <div>
            <b>{st.bossesWon}</b> bosses
          </div>
          <div>
            <b>{run.deck.length}</b> cards
          </div>
          <div>
            <b>{st.combat.cardsPlayed}</b> cards played
          </div>
          <div>
            <b>{st.combat.chargeSpent}</b> Charge spent
          </div>
        </div>
        <button className="btn play wide" onClick={onNew}>
          Climb again
        </button>
      </div>
    </div>
  );
}
