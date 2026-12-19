/** Non-combat screens: title, pair choice, rewards, Peddler, Hearth, Wayside, end. */
import { GIFTS } from '../../engine/gifts.js';
import { KeepTile, keepView } from '../components/Keepsakes.js';
import { useState } from 'react';
import { ACT_LENGTH, attunePrice, attunementNow, ECONOMY, kindledIdOf, kindleTargets, removePrice, runMods, type RunState } from '../../engine/run.js';
import type { CardDef } from '../../engine/types.js';
import { sfx } from '../audio.js';
import { Backdrop, Lamplighter } from '../components/Backdrop.js';
import { CardView } from '../components/Card.js';
import { ActMapView, MapLegend } from './ActMap.js';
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
        <p className="fineprint">Prototype · Autosaves</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

export function PairSelect({ onStart, onBack }: { onStart: (starterId: string, major?: string) => void; onBack: () => void }) {
  const [picked, setPicked] = useState<string[]>(['dawn', 'vigil']);
  // Crystal mana prototype: one Hour is major (2 crystals), the other minor (1).
  const wheelMajor = ctx.rules.mana === 'wheel' && ctx.rules.wheelSplit === 'major';
  // The lead (major) Hour's gift is the starting keepsake (rules.progression.startGift).
  const giftOn = !!ctx.rules.progression?.startGift || (wheelMajor && ctx.rules.majorGift);
  const majorMode = wheelMajor || giftOn;
  const [majorPick, setMajorPick] = useState<string>('dawn');
  const major = picked.includes(majorPick) ? majorPick : picked[0];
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
              <HourGlyph hour={c.id} size={28} color={c.hex} />
            </span>
            <span className="hp-name">{c.name}</span>
          </button>
        ))}
      </div>
      <div className="pair-detail">
        {picked.map((id) => {
          const c = ctx.content.colors.find((x) => x.id === id)!;
          return (
            <div
              key={id}
              className={`hour-card ${majorMode ? (id === major ? 'major' : 'minor') : ''}`}
              style={{ ['--hc' as string]: c.hex }}
              onClick={majorMode ? () => setMajorPick(id) : undefined}
            >
              {majorMode && picked.length === 2 && (
                <div className="mm-tag">
                  {wheelMajor ? (id === major ? 'Major · 2 crystals' : 'Minor · 1 crystal · tap for major') : id === major ? 'Lead · your gift' : 'Tap to lead'}
                </div>
              )}
              {majorMode && giftOn && GIFTS[id] && (
                <p className={`mm-gift ${id === major ? '' : 'off'}`}>
                  <b>{GIFTS[id]!.name}:</b> {GIFTS[id]!.text}
                </p>
              )}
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
            <p>Starting deck: 5 attacks, 4 Blocks, 1 signature card.</p>
            {ctx.rules.baseAttunement > 0 && <p>Each light starts at {ctx.rules.baseAttunement} Attunement.</p>}
          </div>
          <div className="pair-sig-card">
            <CardView c={sig} />
          </div>
        </div>
      )}
      <div className="screen-foot">
        <button className="btn play wide" disabled={!starterId} onClick={() => starterId && onStart(starterId, majorMode ? major : undefined)}>
          Start climb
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
        <CardView c={c} att={att} gives className="big" />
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
        <h2 className="victory">Rewards</h2>
        {gold > 0 && (
          <div className="gold-gain">
            <CoinIcon size={18} /> +{gold}
          </div>
        )}
        <p className="hint">Choose a card. Its Attunement counts once taken.</p>
        <div className="reward-cards">
          {run.rewardCards.map((id, i) => (
            <button key={id} className="reward-card" style={{ ['--i' as string]: i }} onClick={() => (sfx.tap(), setFocus(id))}>
              <CardView c={card(id)} att={attunementAfter(run, id)} gives />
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

export function Shop({
  run,
  onBuy,
  onBuyKeep,
  onRemove,
  onAttune,
  onLeave,
}: {
  run: RunState;
  onBuy: (i: number) => void;
  onBuyKeep: () => void;
  onRemove: (deckIndex: number) => void;
  onAttune: (color: string) => void;
  onLeave: () => void;
}) {
  const [focus, setFocus] = useState<number | null>(null);
  const [removing, setRemoving] = useState(false);
  const [attuning, setAttuning] = useState(false);
  const canAttune = ctx.rules.thirdHour === 'paid' && run.colors.length < ctx.content.colors.length;
  const attuneCost = attunePrice(run, ctx);
  const price = removePrice(run);
  const o = focus !== null ? run.shop[focus] : null;
  return (
    <div className="screen shop-screen">
      <Backdrop act={run.act} />
      <div className="shop-content">
        <h2>The Peddler</h2>
        <p className="flavor">“Lights for sale. New ones too, for a price.”</p>
        <div className="shop-grid">
          {run.shop.map((s, i) => (
            <button key={i} className={`shop-item ${s.sold ? 'sold' : ''} ${s.price > run.gold ? 'pricey' : ''}`} disabled={s.sold} onClick={() => (sfx.tap(), setFocus(i))}>
              <CardView c={card(s.cardId)} att={attunementAfter(run, s.cardId)} gives />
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
        {run.shopKeep && (
          <div className={`shop-keep ${run.shopKeep.sold ? 'sold' : ''}`}>
            <KeepTile v={keepView(run.shopKeep.id, run)} />
            <button
              className="btn"
              disabled={run.shopKeep.sold || run.shopKeep.price > run.gold}
              onClick={() => {
                sfx.coin();
                onBuyKeep();
              }}
            >
              {run.shopKeep.sold ? (
                'Sold'
              ) : (
                <>
                  Buy <CoinIcon size={13} />
                  {run.shopKeep.price}
                </>
              )}
            </button>
          </div>
        )}
        <div className="shop-actions">
          <button className="btn" disabled={price > run.gold} onClick={() => setRemoving(true)}>
            Remove a card <CoinIcon size={13} />
            {price}
          </button>
          {canAttune && (
            <button className="btn" disabled={attuneCost > run.gold} onClick={() => setAttuning(true)}>
              Add a light <CoinIcon size={13} />
              {attuneCost}
            </button>
          )}
          <button className="btn play" onClick={onLeave}>
            Leave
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
      {attuning && (
        <Sheet title="Add a light" subtitle={`Costs ${attuneCost} gold. Its cards join your rewards.`} onClose={() => setAttuning(false)}>
          <div className="hour-picks attune-picks">
            {ctx.content.colors
              .filter((c) => !run.colors.includes(c.id))
              .map((c) => (
                <button
                  key={c.id}
                  className="hour-pick"
                  style={{ ['--hc' as string]: c.hex }}
                  onClick={() => {
                    sfx.coin();
                    onAttune(c.id);
                    setAttuning(false);
                  }}
                >
                  <span className="hp-glyph">
                    <HourGlyph hour={c.id} size={28} color={c.hex} />
                  </span>
                  <span className="hp-name">{c.name}</span>
                </button>
              ))}
          </div>
          <p className="hint">It starts at {ctx.rules.baseAttunement} Attunement.</p>
        </Sheet>
      )}
      {removing && (
        <DeckSheet
          run={run}
          title="Remove a card"
          subtitle={`Costs ${price} gold.`}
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

export function Rest({ run, onRest, onKindle }: { run: RunState; onRest: () => void; onKindle: (deckIndex: number) => void }) {
  const heal = Math.min(run.maxHp - run.hp, Math.round(run.maxHp * ECONOMY.restHealPct) + (runMods(run).hearthHeal ?? 0));
  const [kindling, setKindling] = useState(false);
  const canKindle = !!ctx.rules.progression?.kindle && kindleTargets(run, ctx).length > 0;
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
        <p className="flavor">Someone kept this fire alive.</p>
        <button
          className="btn play wide"
          onClick={() => {
            sfx.heal();
            onRest();
          }}
        >
          <HeartIcon size={16} color="#ff8a8a" /> Rest (+{heal} HP)
        </button>
        {canKindle && (
          <button className="btn wide kindle-btn" onClick={() => (sfx.tap(), setKindling(true))}>
            Kindle a card
          </button>
        )}
      </div>
      {kindling && <KindleSheet run={run} onClose={() => setKindling(false)} onPick={onKindle} />}
    </div>
  );
}

/** Pick a card to Kindle: tap one to compare, then confirm. */
export function KindleSheet({ run, onClose, onPick }: { run: RunState; onClose: () => void; onPick: (deckIndex: number) => void }) {
  const [focus, setFocus] = useState<string | null>(null);
  const ids = deckListing(run.deck).filter(({ id }) => kindledIdOf(ctx, id));
  const up = focus ? kindledIdOf(ctx, focus) : null;
  return (
    <Sheet title="Kindle a card" subtitle="It stays upgraded for the rest of the climb." onClose={onClose}>
      {focus && up ? (
        <div className="kindle-compare">
          <div className="kc-pair">
            <CardView c={card(focus)} />
            <span className="kc-arrow">›</span>
            <CardView c={card(up)} />
          </div>
          <div className="kc-actions">
            <button className="btn" onClick={() => setFocus(null)}>
              Back
            </button>
            <button
              className="btn play"
              onClick={() => {
                sfx.heal();
                onPick(run.deck.indexOf(focus));
              }}
            >
              Kindle {card(focus).name}
            </button>
          </div>
        </div>
      ) : (
        <div className="card-grid">
          {ids.map(({ id, count }) => (
            <button key={id} className="grid-card pickable" onClick={() => (sfx.tap(), setFocus(id))}>
              <CardView c={card(id)} />
              {count > 1 && <span className="count">×{count}</span>}
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}

// ---------------------------------------------------------------------------

/** After a Dread or boss: choose one keepsake, or skip. */
export function KeepsakePick({ run, onPick }: { run: RunState; onPick: (id: string | null) => void }) {
  const [sel, setSel] = useState<string | null>(null);
  const boss = run.nodes[run.nodeIndex] === 'boss';
  const offer = run.keepsakeOffer ?? [];
  return (
    <div className="screen keep-screen">
      <Backdrop act={run.act} />
      <div className="reward-content">
        <h2 className="victory">{boss ? 'Boss keepsake' : 'Dread spoils'}</h2>
        <p className="hint">{boss ? 'Choose one. Each changes a rule.' : 'Choose a keepsake. It works every fight.'}</p>
        <div className={`kp-offer ${offer.length > 2 ? 'three' : ''}`}>
          {offer.map((id) => (
            <KeepTile key={id} v={keepView(id, run)} on={sel === id} onClick={() => (sfx.tap(), setSel(id))} />
          ))}
        </div>
        <button className="btn play wide" disabled={!sel} onClick={() => (sfx.card(), onPick(sel))}>
          {sel ? `Take ${keepView(sel).name}` : 'Choose one'}
        </button>
        <button className="btn ghost wide" onClick={() => onPick(null)}>
          Skip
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
          A cold roadside shrine. Old coins fill the bowl. The offering slot still smells of smoke.
        </p>
        <button
          className="btn wide"
          onClick={() => {
            sfx.coin();
            onGold();
          }}
        >
          <CoinIcon size={14} /> Take: gain {ECONOMY.eventGold} gold
        </button>
        <button className="btn wide" onClick={() => setRemoving(true)}>
          Offer: remove a card
        </button>
      </div>
      {removing && (
        <DeckSheet
          run={run}
          title="Remove a card"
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
  title = 'Deck',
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
            <CardView c={card(id)} att={att} gives />
            {count > 1 && <span className="count">×{count}</span>}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

export function PathSheet({ run, onClose }: { run: RunState; onClose: () => void }) {
  return (
    <Sheet title={`Act ${run.act}: ${ACT_NAMES[run.act - 1]}`} onClose={onClose}>
      <div className="map-sheet">
        <ActMapView run={run} />
        <MapLegend />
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
            ? 'The five lights catch. The long night ends.'
            : `Fell in Act ${run.act}: ${ACT_NAMES[run.act - 1]}, step ${run.nodeIndex + 1}/${ACT_LENGTH}.`}
        </p>
        <div className="stats">
          <div>
            <b>{st.combatsWon}</b> fights won
          </div>
          <div>
            <b>{st.elitesWon}</b> Dreads slain
          </div>
          <div>
            <b>{st.bossesWon}</b> bosses slain
          </div>
          <div>
            <b>{run.deck.length}</b> cards in deck
          </div>
          <div>
            <b>{run.keepsakes?.length ?? 0}</b> keepsakes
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
