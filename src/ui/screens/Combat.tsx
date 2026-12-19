/**
 * The combat screen. Mobile portrait layout:
 *   battlefield (enemies, intents, hero, Wisps)
 *   mana row (Energy, Charge, piles, End turn)
 *   hand (tap to select, tap an enemy to target; or drag a card up)
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type RefObject } from 'react';
import { getEnemy } from '../../engine/content.js';
import {
  aliveEnemies,
  canChannel,
  checkPlay,
  costNow,
  incomingDamage,
  intentOf,
  isSteadfast,
  riderPayment,
  type IntentSummary,
} from '../../engine/combat.js';
import { isTargeted } from '../../engine/content.js';
import type { CardInstance, CombatAction, CombatState, EnemyState, Fighter, StatusId } from '../../engine/types.js';
import { buzz, sfx } from '../audio.js';
import { speedFactor } from '../speed.js';
import { Backdrop, Lamplighter } from '../components/Backdrop.js';
import { CardView } from '../components/Card.js';
import { EnemyArt } from '../components/EnemyArt.js';
import { HourGlyph, ShieldIcon, StatusIcon, STATUS_INFO, SwirlIcon, SwordIcon, UpIcon, ZzzIcon } from '../components/Icons.js';
import { card, colorDef, colorHex, ctx } from '../game.js';
import { cardKeywords, KEYWORDS } from '../text.js';
import { GIFTS } from '../../engine/gifts.js';
import { Sheet } from '../components/Sheet.js';

const REDUCED = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Timing scale: sequences collapse when the player asks for reduced motion. */
const T = (ms: number) => (REDUCED ? Math.min(ms, 60) : ms * speedFactor());
const wait = (ms: number) => new Promise((r) => setTimeout(r, T(ms)));

/** Gap between cards dealt from the draw pile, and one card's flight. */
const DRAW_STAGGER = 95;
const DRAW_DUR = 420;
const SHUFFLE_DUR = 620;

/** Runs a Web Animation unless the player asked for reduced motion. */
function animate(el: Element | null | undefined, frames: Keyframe[], opts: KeyframeAnimationOptions) {
  if (!el || REDUCED || !('animate' in el)) return;
  el.animate(frames, { ...opts, duration: T(Number(opts.duration ?? 0)), delay: T(Number(opts.delay ?? 0)) });
}

const SHAKE: Keyframe[] = [
  { translate: '0 0' },
  { translate: '-7px 0', rotate: '-2deg' },
  { translate: '6px 0', rotate: '1.5deg' },
  { translate: '-3px 0', rotate: '0deg' },
  { translate: '2px 0' },
  { translate: '0 0' },
];
const FLASH: Keyframe[] = [{ filter: 'brightness(1)' }, { filter: 'brightness(2.6) saturate(0)', offset: 0.15 }, { filter: 'brightness(1)' }];

// ---------------------------------------------------------------------------
// Floating numbers
// ---------------------------------------------------------------------------

interface Floater {
  id: number;
  text: string;
  kind: 'dmg' | 'block' | 'heal' | 'status' | 'slash';
  /** Horizontal jitter so stacked hits don't sit on one line. */
  x: number;
  big?: boolean;
}
let floaterId = 1;

/** Spawns floating numbers when a fighter's HP or Block changes. */
function useFloaters(f: Pick<Fighter, 'hp' | 'block' | 'maxHp'>, onHurt?: (n: number) => void) {
  const prev = useRef({ hp: f.hp, block: f.block });
  const [items, setItems] = useState<Floater[]>([]);
  /** The element that shakes and flashes on a hit. */
  const body = useRef<HTMLDivElement>(null);
  const jitter = () => Math.round((Math.random() - 0.5) * 28);
  useEffect(() => {
    const p = prev.current;
    const add: Floater[] = [];
    const dh = f.hp - p.hp;
    const db = f.block - p.block;
    // Block absorbed part of a hit: show the chip even when HP held.
    const blocked = db < 0 && dh <= 0;
    if (dh < 0) {
      const big = -dh >= Math.max(8, f.maxHp * 0.15);
      add.push({ id: floaterId++, text: `${-dh}`, kind: 'dmg', x: jitter(), big });
      add.push({ id: floaterId++, text: '', kind: 'slash', x: jitter() });
      animate(body.current, SHAKE, { duration: big ? 380 : 300, easing: 'ease-out' });
      animate(body.current, FLASH, { duration: 220 });
      onHurt?.(-dh);
    } else if (blocked) {
      add.push({ id: floaterId++, text: 'Blocked', kind: 'status', x: jitter() });
      animate(body.current, [{ translate: '0 0' }, { translate: '-3px 0' }, { translate: '0 0' }], { duration: 160 });
    }
    if (dh > 0) add.push({ id: floaterId++, text: `+${dh}`, kind: 'heal', x: jitter() });
    if (db > 0) add.push({ id: floaterId++, text: `+${db}`, kind: 'block', x: jitter() });
    prev.current = { hp: f.hp, block: f.block };
    if (add.length) {
      setItems((xs) => [...xs, ...add]);
      const ids = add.map((a) => a.id);
      setTimeout(() => setItems((xs) => xs.filter((x) => !ids.includes(x.id))), T(1100));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.hp, f.block]);
  return { items, body };
}

function Floaters({ items }: { items: Floater[] }) {
  return (
    <div className="floaters">
      {items.map((x, i) => (
        <span key={x.id} className={`floater ${x.kind} ${x.big ? 'big' : ''}`} style={{ ['--i' as string]: i, ['--jx' as string]: `${x.x}px` }}>
          {x.kind === 'block' && <ShieldIcon size={14} />}
          {x.text}
        </span>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Small pieces
// ---------------------------------------------------------------------------

function Statuses({ status, onTap }: { status: Fighter['status']; onTap?: (s: StatusId) => void }) {
  const entries = Object.entries(status).filter(([, v]) => (v ?? 0) > 0) as [StatusId, number][];
  if (!entries.length) return null;
  return (
    <div className="statuses">
      {entries.map(([s, v]) => (
        <button key={s} className="status" onClick={(e) => (e.stopPropagation(), onTap?.(s))} aria-label={STATUS_INFO[s]?.name}>
          <StatusIcon status={s} size={13} />
          {s !== 'ward' && <span>{v}</span>}
        </button>
      ))}
    </div>
  );
}

function HpBar({ f, big }: { f: Fighter; big?: boolean }) {
  const pct = Math.max(0, Math.min(1, f.hp / f.maxHp));
  return (
    <div className={`hpbar ${big ? 'big' : ''} ${f.block > 0 ? 'has-block' : ''}`}>
      <div className="hp-trail" style={{ transform: `scaleX(${pct})` }} />
      <div className="hp-fill" style={{ transform: `scaleX(${pct})` }} />
      <div className="hp-text">
        {Math.max(0, f.hp)}/{f.maxHp}
      </div>
      {f.block > 0 && (
        <div className="block-badge" key={f.block}>
          <ShieldIcon size={big ? 22 : 18} color="#8fb4ff" />
          <span>{f.block}</span>
        </div>
      )}
    </div>
  );
}

function IntentBubble({ it }: { it: IntentSummary }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    animate(ref.current, [{ scale: '0.3', opacity: 0 }, { scale: '1.15', opacity: 1, offset: 0.7 }, { scale: '1' }], { duration: 280, easing: 'ease-out' });
  }, []);
  if (it.skipped)
    return (
      <div className="intent skipped" ref={ref}>
        <ZzzIcon size={16} color="#b9c2ff" />
      </div>
    );
  const parts = [];
  if (it.hits > 0)
    parts.push(
      <span key="a" className={`i-atk ${it.area ? 'area' : ''} ${it.pierce ? 'pierce' : ''}`}>
        <SwordIcon size={15} color={it.pierce ? '#ff8a8a' : '#ffd1c2'} />
        {it.damage}
        {it.hits > 1 && <small>×{it.hits}</small>}
      </span>,
    );
  if (it.block > 0)
    parts.push(
      <span key="b" className="i-blk">
        <ShieldIcon size={14} color="#8fb4ff" />
        {it.block}
      </span>,
    );
  if (it.buffs.length) parts.push(<UpIcon key="u" size={14} color="#ff9a7a" />);
  if (it.debuffs.length) parts.push(<SwirlIcon key="d" size={14} color="#c6a8ff" />);
  return (
    <div className={`intent ${it.hits > 0 ? 'attack' : ''}`} ref={ref}>
      {parts}
    </div>
  );
}

function describeIntent(it: IntentSummary, steadfastStall: boolean): string[] {
  if (it.skipped) return ['Stalled. Skips this action.'];
  const out: string[] = [];
  if (it.hits > 0) {
    const who = it.area ? 'you and all Wisps' : 'you';
    out.push(`Attacks ${who} for ${it.damage}${it.hits > 1 ? `×${it.hits}` : ''}.`);
    if (it.pierce) out.push('Pierce: ignores Block.');
  }
  if (it.block > 0) out.push(`Gains ${it.block} Block.`);
  if (it.buffs.length) out.push(`Gains ${it.buffs.map((b) => STATUS_INFO[b]?.name ?? b).join(' and ')}.`);
  if (it.debuffs.length) out.push(`Applies ${it.debuffs.map((b) => STATUS_INFO[b]?.name ?? b).join(' and ')} to you.`);
  if (steadfastStall) out.push('Stalled, but Steadfast: deals half damage.');
  return out;
}

// ---------------------------------------------------------------------------
// Enemy
// ---------------------------------------------------------------------------

function EnemyView({
  s,
  e,
  targetable,
  lunging,
  onTap,
}: {
  s: CombatState;
  e: EnemyState;
  targetable: boolean;
  lunging: 'attack' | 'act' | null;
  onTap: (e: EnemyState) => void;
}) {
  const def = getEnemy(ctx.content, e.defId);
  const it = intentOf(s, ctx, e);
  const { items, body } = useFloaters(e, () => sfx.hit());
  const dead = e.hp <= 0;
  const wasDead = useRef(dead);
  useEffect(() => {
    if (dead && !wasDead.current) setTimeout(() => sfx.kill(), 120);
    wasDead.current = dead;
  }, [dead]);
  return (
    <div
      className={`enemy tier-${def.tier} ${targetable && !dead ? 'targetable' : ''} ${dead ? 'dead' : ''} ${lunging === 'attack' ? 'lunge' : ''} ${lunging === 'act' ? 'flex' : ''}`}
      data-enemy={e.uid}
      onClick={() => !dead && onTap(e)}
    >
      {!dead && <IntentBubble key={`${e.intent}:${s.turn}:${e.stalled}`} it={it} />}
      <div className="enemy-body" ref={body}>
        <EnemyArt id={e.defId} />
        {e.stalled && !dead && <div className="stalled-tag">Stalled</div>}
        <Floaters items={items} />
      </div>
      {!dead && (
        <>
          <div className="enemy-name">{def.name}</div>
          <HpBar f={e} />
          <Statuses status={e.status} onTap={() => onTap(e)} />
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Combat
// ---------------------------------------------------------------------------

export interface CombatProps {
  s: CombatState;
  act: number;
  colors: string[];
  onAction: (a: CombatAction) => void;
  /** No input (victory banner, animations). */
  frozen?: boolean;
}

type Info = { kind: 'enemy'; uid: number } | { kind: 'status'; status: StatusId; n: number } | { kind: 'charge'; color: string } | { kind: 'pile'; which: 'draw' | 'discard' | 'faded' } | { kind: 'crystals' };

/** A card in flight between the hand, the field and the piles. */
interface Ghost {
  id: number;
  /** Face-up card, or a card back when absent. */
  defId?: string;
  x: number;
  y: number;
  w: number;
  frames: Keyframe[];
  dur: number;
  delay: number;
  easing: string;
}

interface Banner {
  id: number;
  text: string;
  sub?: string;
  kind: 'player' | 'enemy';
}

type Pt = { x: number; y: number };
const centerOf = (el: Element | null | undefined): Pt | null => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

export function Combat({ s, act, colors, onAction, frozen }: CombatProps) {
  const [sel, setSel] = useState<number | null>(null);
  const [rider, setRider] = useState(true);
  const [info, setInfo] = useState<Info | null>(null);
  const [busy, setBusy] = useState(false);
  const [lunge, setLunge] = useState<{ uid: number; kind: 'attack' | 'act' } | null>(null);
  const [wispStrike, setWispStrike] = useState(false);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [ghosts, setGhosts] = useState<Ghost[]>([]);
  const [drag, setDrag] = useState<{ uid: number; x: number; y: number; over: number | 'field' | null } | null>(null);
  /** While set, the hand shows these cards instead of `s.hand` (enemy turn). */
  const [holdHand, setHoldHand] = useState<CardInstance[] | null>(null);
  /** While set, the pile counters show these numbers (cards in flight). */
  const [pileView, setPileView] = useState<{ draw: number; discard: number } | null>(null);
  /** While set, Energy shows this instead of `s.energy` (refill waits for your turn). */
  const [holdEnergy, setHoldEnergy] = useState<number | null>(null);
  const [holdCrystals, setHoldCrystals] = useState<string[] | null>(null);
  const [shuffling, setShuffling] = useState(0);
  const [refill, setRefill] = useState(0);
  /** Cards flying in from the draw pile: uid -> delay in ms. */
  const [entering, setEntering] = useState<Map<number, number>>(new Map());
  const handRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const drawRef = useRef<HTMLButtonElement>(null);
  const discardRef = useRef<HTMLButtonElement>(null);
  const pointer = useRef<{ uid: number; x0: number; y0: number; dragging: boolean } | null>(null);
  const timers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, T(ms)));
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const latest = useRef(s);
  latest.current = s;
  const locked = frozen || busy || s.phase !== 'player';

  const shownHand = holdHand ?? s.hand;
  const selInst = s.hand.find((c) => c.uid === sel) ?? null;
  const selCard = selInst ? card(selInst.defId) : null;
  const selPay = selCard ? riderPayment(s, ctx, selCard) : null;

  // Deselect when the selected card leaves the hand.
  useEffect(() => {
    if (sel !== null && !s.hand.some((c) => c.uid === sel)) setSel(null);
  }, [s.hand, sel]);

  const addGhost = (g: Omit<Ghost, 'id'>) => {
    const id = floaterId++;
    setGhosts((xs) => [...xs, { ...g, id }]);
    later(() => setGhosts((xs) => xs.filter((x) => x.id !== id)), g.delay + g.dur + 40);
  };

  // ---- Draws and reshuffles ----
  // Whenever cards appear in the shown hand, they fly in from the draw pile one by one.
  // If the draw pile ran out on the way, the discard pile riffles back into it first.
  const seen = useRef<Set<number> | null>(null);
  const prevPiles = useRef({ draw: s.drawPile.map((c) => c.uid), discard: s.discardPile.map((c) => c.uid), hand: s.hand.map((c) => c.uid) });
  useLayoutEffect(() => {
    const first = seen.current === null;
    const old = seen.current ?? new Set<number>();
    const fresh = shownHand.filter((c) => !old.has(c.uid));
    seen.current = new Set(shownHand.map((c) => c.uid));
    const p = prevPiles.current;
    if (holdHand === null) prevPiles.current = { draw: s.drawPile.map((c) => c.uid), discard: s.discardPile.map((c) => c.uid), hand: s.hand.map((c) => c.uid) };
    if (!fresh.length || holdHand !== null || frozen) return;

    // Cards back in the draw pile, or drawn, that sat in the discard pile or hand: a reshuffle.
    const wasOut = new Set([...p.discard, ...p.hand]);
    const reshuffled = !first && (s.drawPile.some((c) => wasOut.has(c.uid)) || fresh.some((c) => wasOut.has(c.uid)));
    const finalDraw = s.drawPile.length;
    const finalDiscard = s.discardPile.length;
    const n = fresh.length;
    const R = reshuffled ? Math.max(1, finalDraw + n - p.draw.length) : 0;
    const base = (first ? 380 : 60) + (reshuffled ? SHUFFLE_DUR : 0);

    const next = new Map<number, number>();
    fresh.forEach((c, k) => next.set(c.uid, base + k * DRAW_STAGGER));
    setEntering((m) => new Map([...m, ...next]));
    later(() => setEntering((m) => {
      const out = new Map(m);
      for (const uid of next.keys()) out.delete(uid);
      return out;
    }), base + n * DRAW_STAGGER + DRAW_DUR);

    // Pile counters follow the cards.
    let draw = finalDraw + n - R;
    setPileView({ draw, discard: finalDiscard + R });
    if (reshuffled) {
      const from = centerOf(discardRef.current);
      const to = centerOf(drawRef.current);
      if (from && to) {
        const shown = Math.min(R, 8);
        for (let i = 0; i < shown; i++) {
          const lift = 70 + (i % 3) * 18;
          addGhost({
            x: from.x,
            y: from.y,
            w: 34,
            dur: 360,
            delay: 40 + i * 30,
            easing: 'cubic-bezier(.4,0,.2,1)',
            frames: [
              { transform: 'translate(-50%,-50%) rotate(0deg) scale(.9)', opacity: 0 },
              { transform: `translate(calc(-50% + ${(to.x - from.x) / 2}px), calc(-50% - ${lift}px)) rotate(${i % 2 ? 160 : -160}deg) scale(1.1)`, opacity: 1, offset: 0.5 },
              { transform: `translate(calc(-50% + ${to.x - from.x}px), calc(-50% + ${to.y - from.y}px)) rotate(360deg) scale(.9)`, opacity: 1 },
            ],
          });
        }
      }
      sfx.shuffle();
      setShuffling((k) => k + 1);
      const full = draw + R;
      later(() => setPileView({ draw: full, discard: finalDiscard }), SHUFFLE_DUR - 120);
      draw += R;
    }
    fresh.forEach((_, k) => {
      const t = base + k * DRAW_STAGGER;
      sfx.draw(T(t) / 1000);
      later(() => setPileView((v) => (v ? { ...v, draw: v.draw - 1 } : v)), t);
    });
    later(() => setPileView(null), base + n * DRAW_STAGGER + 20);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownHand]);

  const player = useFloaters(s.player, (n) => {
    sfx.hurt();
    buzz(n >= 10 ? 60 : 25);
    if (n >= Math.max(8, s.player.maxHp * 0.15))
      animate(fieldRef.current, [{ translate: '0 0' }, { translate: '0 6px' }, { translate: '0 -4px' }, { translate: '0 2px' }, { translate: '0 0' }], { duration: 260 });
  });

  const select = useCallback(
    (uid: number | null) => {
      if (locked) return;
      setSel(uid);
      if (uid !== null) {
        sfx.tap();
        const inst = s.hand.find((c) => c.uid === uid);
        const pay = inst ? riderPayment(s, ctx, card(inst.defId)) : null;
        setRider(!!pay && pay.hp === 0);
      }
    },
    [locked, s],
  );

  /** The played card flies to its target, then drops into the discard pile. */
  const flyFrom = (uid: number, target?: number) => {
    const el = handRef.current?.querySelector<HTMLElement>(`[data-uid="${uid}"] .card`);
    const inst = s.hand.find((c) => c.uid === uid);
    if (!el || !inst) return;
    const r = el.getBoundingClientRect();
    const tEl = target !== undefined ? fieldRef.current?.querySelector<HTMLElement>(`[data-enemy="${target}"] .enemy-body`) : fieldRef.current;
    const tr = tEl?.getBoundingClientRect();
    const tx = target !== undefined && tr ? tr.left + tr.width / 2 : window.innerWidth / 2;
    const ty = target !== undefined && tr ? tr.top + tr.height * 0.5 : tr ? tr.top + tr.height * 0.42 : window.innerHeight / 3;
    const d = centerOf(discardRef.current) ?? { x: window.innerWidth - 40, y: window.innerHeight - 200 };
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const at = (x: number, y: number, rot: number, sc: number) => `translate(calc(-50% + ${x - cx}px), calc(-50% + ${y - cy}px)) rotate(${rot}deg) scale(${sc})`;
    addGhost({
      defId: inst.defId,
      x: cx,
      y: cy,
      w: r.width,
      dur: 560,
      delay: 0,
      easing: 'linear',
      frames: [
        { transform: at(cx, cy, 0, 1), opacity: 1, easing: 'ease-out' },
        { transform: at(cx, cy - 50, 0, 1.2), opacity: 1, offset: 0.12, easing: 'cubic-bezier(.55,0,.9,.4)' },
        { transform: at(tx, ty, 8, 0.7), opacity: 1, offset: 0.36, easing: 'ease-out' },
        { transform: at(tx, ty - 12, -6, 0.55), opacity: 0.9, offset: 0.55, easing: 'ease-in' },
        { transform: at(d.x, d.y, 30, 0.25), opacity: 0 },
      ],
    });
  };

  const play = (uid: number, target?: number) => {
    if (locked) return;
    const inst = s.hand.find((c) => c.uid === uid);
    if (!inst) return;
    const c = card(inst.defId);
    let tgt = target;
    if (isTargeted(c) && tgt === undefined) {
      const alive = aliveEnemies(s);
      if (alive.length === 1) tgt = alive[0]?.uid;
    }
    const chk = checkPlay(s, ctx, uid, isTargeted(c) ? tgt : undefined);
    if (!chk.ok) {
      sfx.deny();
      const el = handRef.current?.querySelector(`[data-uid="${uid}"] .card`);
      animate(el, SHAKE, { duration: 280 });
      if (chk.reason === 'energy') animate(document.querySelector('.energy, .crystal-row'), SHAKE, { duration: 300 });
      return;
    }
    const pay = riderPayment(s, ctx, c);
    const useCharge = uid === sel ? rider && !!pay : !!pay && pay.hp === 0;
    flyFrom(uid, isTargeted(c) ? tgt : undefined);
    sfx.card();
    for (const col of c.colors) setTimeout(() => sfx.charge(col), 120);
    if (c.effects.some((e) => e.type === 'summon')) setTimeout(() => sfx.wisp(), 200);
    if (c.effects.some((e) => e.type === 'block')) setTimeout(() => sfx.block(), 160);
    setSel(null);
    // The effect lands when the card reaches its target.
    // Hide the card in hand right away; it is in flight.
    setBusy(true);
    setHoldHand(s.hand.filter((h) => h.uid !== uid));
    later(() => {
      onAction({ type: 'play', uid, target: isTargeted(c) ? tgt : undefined, useCharge });
      setHoldHand(null);
      setBusy(false);
    }, 200);
  };

  const channel = (uid: number, mode: 'charge' | 'draw') => {
    if (locked) return;
    sfx.card();
    setSel(null);
    onAction({ type: 'channel', uid, mode });
  };

  const showBanner = (b: Omit<Banner, 'id'>, ms: number) => {
    const id = floaterId++;
    setBanner({ ...b, id });
    later(() => setBanner((x) => (x?.id === id ? null : x)), ms);
  };

  const endTurn = async () => {
    if (locked) return;
    setSel(null);
    setBusy(true);
    const before = s;

    // 1. The hand slides onto the discard pile (Hold cards stay).
    const kept = before.hand.filter((c) => card(c.defId).hold);
    const gone = before.hand.filter((c) => !card(c.defId).hold);
    const d = centerOf(discardRef.current);
    let landed = before.discardPile.length;
    gone.forEach((inst, i) => {
      const el = handRef.current?.querySelector<HTMLElement>(`[data-uid="${inst.uid}"] .card`);
      if (!el || !d) return;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const delay = i * 55;
      addGhost({
        defId: inst.defId,
        x: cx,
        y: cy,
        w: r.width,
        dur: 340,
        delay,
        easing: 'cubic-bezier(.5,0,.75,0)',
        frames: [
          { transform: 'translate(-50%,-50%) rotate(0deg) scale(1)', opacity: 1 },
          { transform: `translate(calc(-50% + ${(d.x - cx) * 0.3}px), calc(-50% - 30px)) rotate(10deg) scale(.8)`, opacity: 1, offset: 0.35 },
          { transform: `translate(calc(-50% + ${d.x - cx}px), calc(-50% + ${d.y - cy}px)) rotate(40deg) scale(.22)`, opacity: 0.6 },
        ],
      });
      sfx.discard(T(delay) / 1000);
      later(() => setPileView({ draw: before.drawPile.length, discard: ++landed }), delay + 330);
    });
    setHoldHand(kept);
    setPileView({ draw: before.drawPile.length, discard: before.discardPile.length });
    if (gone.length) await wait(gone.length * 55 + 300);

    // 2. Wisps strike.
    if (before.wisps.length) {
      setWispStrike(true);
      await wait(380);
      setWispStrike(false);
    }

    // 3. Enemy turn: each enemy acts in order. The state lands on the first attacker's blow.
    showBanner({ text: 'Enemy turn', kind: 'enemy' }, 1000);
    sfx.enemyTurn();
    await wait(620);
    setHoldEnergy(before.energy);
    setHoldCrystals(before.crystals ?? null);
    let applied = false;
    const apply = () => {
      if (applied) return;
      applied = true;
      onAction({ type: 'endTurn' });
    };
    for (const e of aliveEnemies(before)) {
      const it = intentOf(before, ctx, e);
      if (it.skipped) {
        animate(fieldRef.current?.querySelector(`[data-enemy="${e.uid}"] .enemy-body`), [{ rotate: '0deg' }, { rotate: '-4deg' }, { rotate: '3deg' }, { rotate: '0deg' }], { duration: 360 });
        await wait(300);
        continue;
      }
      const attacks = it.hits > 0;
      setLunge({ uid: e.uid, kind: attacks ? 'attack' : 'act' });
      await wait(150);
      if (attacks) {
        apply();
        if (applied && aliveEnemies(before)[0]?.uid !== e.uid) animate(fieldRef.current?.querySelector('.hero'), SHAKE, { duration: 280 });
      }
      await wait(270);
      setLunge(null);
      await wait(40);
    }
    apply();
    await wait(200);

    // 4. Your turn: banner, Energy refills, then the new hand is dealt.
    const now = latest.current;
    if (now.phase === 'player') {
      showBanner({ text: 'Your turn', sub: `Turn ${now.turn}`, kind: 'player' }, 1100);
      sfx.turn();
      await wait(380);
      setHoldEnergy(null);
      setHoldCrystals(null);
      setRefill((k) => k + 1);
      sfx.refill();
      setPileView(null);
      setHoldHand(null);
      await wait(280);
    } else {
      setHoldEnergy(null);
      setPileView(null);
      setHoldHand(null);
    }
    setBusy(false);
  };

  const onEnemyTap = (e: EnemyState) => {
    if (!locked && selCard && isTargeted(selCard) && checkPlay(s, ctx, selInst!.uid, e.uid).ok) {
      play(selInst!.uid, e.uid);
      return;
    }
    setInfo({ kind: 'enemy', uid: e.uid });
  };

  // ---- Drag to play ----
  const hitTest = (x: number, y: number): number | 'field' | null => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-enemy]');
    if (el) return Number(el.dataset.enemy);
    const hand = handRef.current?.getBoundingClientRect();
    if (hand && y < hand.top - 10) return 'field';
    return null;
  };

  const onCardDown = (e: RPointerEvent, inst: CardInstance) => {
    if (locked) return;
    pointer.current = { uid: inst.uid, x0: e.clientX, y0: e.clientY, dragging: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onCardMove = (e: RPointerEvent) => {
    const p = pointer.current;
    if (!p) return;
    const dy = e.clientY - p.y0;
    const dx = e.clientX - p.x0;
    if (!p.dragging && (dy < -14 || Math.hypot(dx, dy) > 22)) {
      const inst = s.hand.find((c) => c.uid === p.uid);
      if (!inst || !checkPlayLoose(s, inst)) return;
      p.dragging = true;
      setSel(p.uid);
      const pay = riderPayment(s, ctx, card(inst.defId));
      setRider(!!pay && pay.hp === 0);
    }
    if (p.dragging) setDrag({ uid: p.uid, x: e.clientX, y: e.clientY, over: hitTest(e.clientX, e.clientY) });
  };
  const onCardUp = (e: RPointerEvent) => {
    const p = pointer.current;
    pointer.current = null;
    if (!p) return;
    if (!p.dragging) {
      select(sel === p.uid ? null : p.uid);
      return;
    }
    setDrag(null);
    const over = hitTest(e.clientX, e.clientY);
    const inst = s.hand.find((c) => c.uid === p.uid);
    if (!inst || over === null) return;
    const c = card(inst.defId);
    if (typeof over === 'number') play(p.uid, isTargeted(c) ? over : undefined);
    else if (!isTargeted(c) || aliveEnemies(s).length === 1) play(p.uid);
  };

  // ---- Derived ----
  const incoming = incomingDamage(s, ctx);
  const vigilBlock = colors.includes('vigil') || (s.charge.vigil ?? 0) > 0 ? (s.charge.vigil ?? 0) : 0;
  const through = Math.max(0, incoming - s.player.block - vigilBlock);
  const shownColors = useMemo(() => {
    const set = new Set(colors);
    for (const [c, v] of Object.entries(s.charge)) if ((v ?? 0) > 0) set.add(c);
    for (const inst of s.hand) for (const c of card(inst.defId).colors) set.add(c);
    return ctx.content.colors.map((c) => c.id).filter((c) => set.has(c));
  }, [colors, s.charge, s.hand]);
  const targeting = !drag && !!selCard && isTargeted(selCard) && checkPlayLoose(s, selInst!) && !locked;
  const heroGlow = colorHex(colors[0]);
  const energy = holdEnergy ?? s.energy;
  const crystals = holdCrystals ?? s.crystals;
  const drawN = pileView?.draw ?? s.drawPile.length;
  const discardN = pileView?.discard ?? s.discardPile.length;
  // Nothing left to play: the End turn button calls for attention.
  const stuck = !locked && holdHand === null && entering.size === 0 && !s.hand.some((c) => checkPlayLoose(s, c));

  return (
    <div className={`combat ${frozen ? 'frozen' : ''} ${targeting || (drag && drag.over !== null) ? 'is-targeting' : ''}`}>
      <div className="field" ref={fieldRef} onClick={() => sel !== null && !targeting && setSel(null)}>
        <Backdrop act={act} />
        <div className={`enemies n${s.enemies.length}`}>
          {s.enemies.map((e) => (
            <EnemyView
              key={e.uid}
              s={s}
              e={e}
              targetable={targeting || (!!drag && drag.over === e.uid)}
              lunging={lunge?.uid === e.uid ? lunge.kind : null}
              onTap={onEnemyTap}
            />
          ))}
        </div>
        <div className="hero-row">
          <div className="hero" ref={player.body}>
            <Lamplighter glow={heroGlow} />
            <Floaters items={player.items} />
          </div>
          <div className={`wisps ${wispStrike ? 'strike' : ''}`}>
            {s.wisps.map((w, i) => (
              <div key={i} className="wisp" style={{ ['--d' as string]: `${i * 0.4}s` }} title="Wisp">
                <span className="wisp-orb" />
                <span className="wisp-pow">{w.power}</span>
                {w.grow > 0 && <span className="wisp-grow">+{w.grow}</span>}
              </div>
            ))}
          </div>
          <div className="hero-stats">
            <HpBar f={s.player} big />
            <div className="hero-sub">
              <Statuses status={s.player.status} onTap={(st) => setInfo({ kind: 'status', status: st, n: s.player.status[st] ?? 0 })} />
              {incoming > 0 && (
                <div className={`incoming ${through > 0 ? 'hurts' : 'safe'}`}>
                  <SwordIcon size={12} />
                  {s.player.block + vigilBlock > 0 ? (
                    <>
                      {incoming}
                      <span className="arrow">→</span>
                      {through > 0 ? `${through} through` : 'blocked'}
                    </>
                  ) : (
                    `${incoming} incoming`
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
        {selCard && (
          <div className="glossary">
            {cardKeywords(selCard).map((k) => (
              <div key={k}>
                <b>{k}:</b> {KEYWORDS[k]}
              </div>
            ))}
          </div>
        )}
        {banner && (
          <div key={banner.id} className={`turn-banner ${banner.kind}`} role="status">
            <div className="tb-band" />
            <div className="tb-text">{banner.text}</div>
            {banner.sub && <div className="tb-sub">{banner.sub}</div>}
          </div>
        )}
      </div>

      <div className="mana-row">
        {crystals ? (
          <CrystalRow crystals={crystals} max={s.maxEnergy} refill={refill} onTap={() => setInfo({ kind: 'crystals' })} />
        ) : (
          <div className={`energy ${energy === 0 ? 'empty' : ''} ${refill ? `refill-${refill % 2}` : ''}`}>
            <span className="e-num" key={`e${energy}`}>
              {energy}
            </span>
            <span className="e-max">/{s.maxEnergy}</span>
          </div>
        )}
        <div className="charges">
          {shownColors.map((c) => (
            <ChargeOrb key={c} color={c} n={s.charge[c] ?? 0} wisps={s.wisps.length} onTap={() => setInfo({ kind: 'charge', color: c })} />
          ))}
        </div>
        <div className="piles">
          <button className={`pile draw ${shuffling ? `shuffle-${shuffling % 2}` : ''}`} ref={drawRef} onClick={() => setInfo({ kind: 'pile', which: 'draw' })} aria-label="Draw pile">
            <span className="pile-n" key={`d${drawN}`}>
              {drawN}
            </span>
            <span className="pile-l">Draw</span>
            {shuffling > 0 && (
              <span className="shuffle-tag" key={`s${shuffling}`}>
                Shuffle
              </span>
            )}
          </button>
          <button className="pile discard" ref={discardRef} onClick={() => setInfo({ kind: 'pile', which: 'discard' })} aria-label="Discard pile">
            <span className="pile-n" key={`x${discardN}`}>
              {discardN}
            </span>
            <span className="pile-l">Discard</span>
          </button>
        </div>
        <button className={`end-turn ${stuck ? 'stuck' : ''}`} disabled={locked} onClick={endTurn}>
          End
          <br />
          turn
        </button>
      </div>

      <div className="hand-zone" ref={handRef}>
        {selInst && selCard && !locked && !drag && (
          <ActionBar
            s={s}
            inst={selInst}
            rider={rider}
            pay={selPay}
            onRider={() => setRider((r) => !r)}
            onPlay={() => play(selInst.uid)}
            onChannel={(m) => channel(selInst.uid, m)}
          />
        )}
        <Hand
          s={s}
          cards={shownHand}
          sel={sel}
          dragUid={drag?.uid ?? null}
          locked={locked}
          entering={entering}
          drawFrom={drawRef}
          onDown={onCardDown}
          onMove={onCardMove}
          onUp={onCardUp}
        />
      </div>

      {drag && (
        <div className={`drag-ghost ${drag.over !== null ? 'armed' : ''}`} style={{ left: drag.x, top: drag.y }}>
          <CardView c={card(s.hand.find((c) => c.uid === drag.uid)?.defId ?? 'dawn_glimmer')} att={s.attunement} />
        </div>
      )}
      {ghosts.map((g) => (
        <GhostCard key={g.id} g={g} />
      ))}

      {s.pending && !frozen && <ForeseeSheet s={s} onDone={(discard, top) => onAction({ type: 'foresee', discard, top })} />}
      {info && <InfoSheet s={s} info={info} onClose={() => setInfo(null)} />}
    </div>
  );
}

function GhostCard({ g }: { g: Ghost }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (REDUCED) {
      el.style.opacity = '0';
      return;
    }
    el.animate(g.frames, { duration: T(g.dur), delay: T(g.delay), easing: g.easing, fill: 'both' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div ref={ref} className={`ghost-card ${g.defId ? '' : 'back'}`} style={{ left: g.x, top: g.y, ['--cw' as string]: `${g.w}px` }}>
      {g.defId ? <CardView c={card(g.defId)} /> : <span className="card-back" />}
    </div>
  );
}

/** Playable apart from target choice. */
function checkPlayLoose(s: CombatState, inst: CardInstance): boolean {
  const c = card(inst.defId);
  const t = isTargeted(c) ? aliveEnemies(s)[0]?.uid : undefined;
  return checkPlay(s, ctx, inst.uid, t).ok;
}

/** Crystal mana: one gem per crystal left, coloured by Hour; wild gems are amber. Spent slots stay as empty sockets. */
function CrystalRow({ crystals, max, refill, onTap }: { crystals: string[]; max: number; refill: number; onTap: () => void }) {
  const empty = Math.max(0, max - crystals.length);
  return (
    <button className={`crystal-row ${refill ? `refill-${refill % 2}` : ''}`} onClick={onTap} aria-label={`${crystals.length} crystals`}>
      {crystals.map((h, i) => (
        <span key={`${i}${h}`} className={`gem ${h === 'any' ? 'wild' : ''}`} style={{ ['--hc' as string]: h === 'any' ? '#f1e6cf' : colorHex(h) }}>
          {h === 'any' ? <b aria-hidden>✦</b> : <HourGlyph hour={h} size={12} color="#0b0809" />}
        </span>
      ))}
      {Array.from({ length: empty }, (_, i) => (
        <span key={`x${i}`} className="gem spent" />
      ))}
    </button>
  );
}

function ChargeOrb({ color, n, wisps, onTap }: { color: string; n: number; wisps: number; onTap: () => void }) {
  const quirk = colorDef(color)?.quirk;
  let hint = '';
  const conv = Math.floor(n / ctx.rules.quirkChargeDivisor);
  if (quirk === 'chargeToDamage' && conv > 0) hint = `${conv} dmg`;
  if (quirk === 'chargeToBlock' && conv > 0) hint = `${conv} blk`;
  if (quirk === 'chargePersists' && n > 0) hint = 'kept';
  if (quirk === 'chargePerWisp' && wisps > 0) hint = `+${wisps}/turn`;
  if (quirk === 'hpForCharge') hint = 'HP pays';
  const prev = useRef(n);
  const [pulse, setPulse] = useState(0);
  useEffect(() => {
    if (n > prev.current) setPulse((p) => p + 1);
    prev.current = n;
  }, [n]);
  return (
    <button className={`charge ${n > 0 ? 'lit' : ''}`} style={{ ['--hc' as string]: colorHex(color) }} onClick={onTap} aria-label={`${colorDef(color)?.name} Charge ${n}`}>
      <span className={`charge-orb ${pulse ? `pulse-${pulse % 2}` : ''}`}>
        <HourGlyph hour={color} size={14} color={n > 0 ? '#0b1024' : colorHex(color)} />
        <span className="charge-n">{n}</span>
      </span>
      <span className="charge-hint">{hint}</span>
    </button>
  );
}

function Hand({
  s,
  cards,
  sel,
  dragUid,
  locked,
  entering,
  drawFrom,
  onDown,
  onMove,
  onUp,
}: {
  s: CombatState;
  cards: CardInstance[];
  sel: number | null;
  dragUid: number | null;
  locked: boolean;
  entering: Map<number, number>;
  drawFrom: RefObject<HTMLElement | null>;
  onDown: (e: RPointerEvent, inst: CardInstance) => void;
  onMove: (e: RPointerEvent) => void;
  onUp: (e: RPointerEvent) => void;
}) {
  const n = cards.length;
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: Math.min(window.innerWidth, 520), h: 172 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const { w, h } = box;
  const arc = n > 6 ? 1.6 : 3;
  const arcMax = arc * ((n - 1) / 2) ** 2;
  const cardW = Math.max(70, Math.min(118, w * 0.29, ((h - 20 - Math.min(arcMax, 14)) * 5) / 7));
  // Fan angle per card; the whole fan stays within about ±9° so outer corners stay on screen.
  const tilt = n > 1 ? Math.min(4.5, 18 / (n - 1)) : 0;
  const maxRot = (tilt * (n - 1)) / 2;
  // A card rotates about its bottom centre, so its top corner swings out by h·sin(θ).
  const pad = 6 + cardW * 1.4 * Math.sin((maxRot * Math.PI) / 180);
  const avail = w - 2 * pad - cardW;
  const step = n > 1 ? Math.min(cardW * 0.92, avail / (n - 1)) : 0;
  // Crowded: each card's rules text wraps inside the strip its right neighbour leaves visible.
  const crowded = n > 1 && step < cardW * 0.8;
  const total = step * (n - 1) + cardW;
  const left0 = (w - total) / 2;
  const mid = (n - 1) / 2;
  const handBox = entering.size ? ref.current?.getBoundingClientRect() : undefined;
  const from = entering.size ? centerOf(drawFrom.current) : null;
  return (
    <div className={`hand ${crowded ? 'crowded' : ''}`} ref={ref} style={{ ['--cw' as string]: `${cardW}px`, ['--vis' as string]: `${step}px` }}>
      {cards.map((inst, i) => {
        const c = card(inst.defId);
        const off = i - mid;
        const selected = inst.uid === sel && dragUid !== inst.uid;
        const playable = !locked && checkPlayLoose(s, inst);
        const pay = riderPayment(s, ctx, c);
        const rot = selected ? 0 : off * tilt;
        const y = selected ? -56 : Math.min(14, Math.abs(off) ** 2 * arc);
        const left = selected ? (w - cardW) / 2 : left0 + i * step;
        const delay = entering.get(inst.uid);
        const drawing = delay !== undefined && !!from && !!handBox;
        const fx = drawing ? from!.x - (handBox!.left + left + cardW / 2) : 0;
        const fy = drawing ? from!.y - (handBox!.top + 12 + (cardW * 7) / 10 + y) : 0;
        return (
          <div
            key={inst.uid}
            data-uid={inst.uid}
            className={`hand-card ${selected ? 'selected' : ''} ${playable ? 'playable' : ''} ${dragUid === inst.uid ? 'dragging' : ''} ${drawing ? 'drawing' : ''}`}
            style={{
              transform: `translateX(${left}px) translateY(${y}px) rotate(${rot}deg) scale(${selected ? 1.32 : 1})`,
              zIndex: selected ? 50 : 10 + i,
              ...(drawing ? { ['--fx' as string]: `${fx}px`, ['--fy' as string]: `${fy}px`, ['--dd' as string]: `${T(delay!)}ms` } : {}),
            }}
            onPointerDown={(e) => onDown(e, inst)}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            <CardView c={c} att={s.attunement} crystals={s.crystals} energy={s.energy} riderReady={!!pay && pay.hp === 0} />
          </div>
        );
      })}
    </div>
  );
}

function ActionBar({
  s,
  inst,
  rider,
  pay,
  onRider,
  onPlay,
  onChannel,
}: {
  s: CombatState;
  inst: CardInstance;
  rider: boolean;
  pay: { charge: number; hp: number } | null;
  onRider: () => void;
  onPlay: () => void;
  onChannel: (m: 'charge' | 'draw') => void;
}) {
  const c = card(inst.defId);
  const targeted = isTargeted(c);
  const alive = aliveEnemies(s);
  const chk = checkPlay(s, ctx, inst.uid, targeted ? alive[0]?.uid : undefined);
  if (!chk.ok && chk.reason === 'gate') {
    const need = Object.entries(c.req)
      .filter(([col, v]) => (s.attunement[col] ?? 0) < (v ?? 0))
      .map(([col, v]) => `${colorDef(col)?.name} ${v} (have ${s.attunement[col] ?? 0})`)
      .join(', ');
    const can = canChannel(s, ctx, inst.uid);
    const col = c.colors[0];
    return (
      <div className="action-bar">
        <div className="ab-note">Needs Attunement: {need}</div>
        {can ? (
          <div className="ab-row">
            <button className="btn small" onClick={() => onChannel('charge')}>
              Channel: +1 {col && <HourGlyph hour={col} size={12} color={colorHex(col)} />}
            </button>
            <button className="btn small" onClick={() => onChannel('draw')}>
              Channel: draw 1
            </button>
          </div>
        ) : (
          <div className="ab-note dim">Channel used this turn.</div>
        )}
      </div>
    );
  }
  const reason = !chk.ok
    ? chk.reason === 'energy'
      ? s.crystals
        ? `Needs ${costNow(s, c)} crystals`
        : `Needs ${c.cost} Energy`
      : chk.reason === 'toll'
        ? 'Not enough HP'
        : null
    : null;
  return (
    <div className="action-bar">
      {c.charge && (
        <button className={`rider-toggle ${rider && pay ? 'on' : ''}`} disabled={!pay} onClick={onRider} style={{ ['--rc' as string]: colorHex(c.charge.color) }}>
          <span className="rt-box">{rider && pay ? '✓' : ''}</span>
          <HourGlyph hour={c.charge.color} size={12} color={colorHex(c.charge.color)} />
          {pay
            ? pay.hp > 0
              ? `Rider: ${pay.charge} Charge + ${pay.hp} HP`
              : `Rider: spend ${pay.charge} Charge`
            : `Rider needs ${c.charge.cost} Charge (have ${s.charge[c.charge.color] ?? 0})`}
        </button>
      )}
      {reason ? (
        <div className="ab-note">{reason}</div>
      ) : targeted && alive.length > 1 ? (
        <div className="ab-note glow">Tap an enemy</div>
      ) : (
        <button className="btn play" onClick={onPlay}>
          Play
        </button>
      )}
    </div>
  );
}

function ForeseeSheet({ s, onDone }: { s: CombatState; onDone: (discard: number[], top: number[]) => void }) {
  const p = s.pending!;
  const [order, setOrder] = useState(() => p.cards.map((c) => c.uid));
  const [gone, setGone] = useState<Set<number>>(new Set());
  const byUid = new Map(p.cards.map((c) => [c.uid, c]));
  const move = (i: number, d: number) =>
    setOrder((o) => {
      const j = i + d;
      if (j < 0 || j >= o.length) return o;
      const n = [...o];
      [n[i], n[j]] = [n[j] as number, n[i] as number];
      return n;
    });
  return (
    <Sheet title={`Foresee ${p.cards.length}`} subtitle="Tap to discard. Leftmost is drawn first." onClose={null}>
      <div className="foresee">
        {order.map((uid, i) => {
          const inst = byUid.get(uid)!;
          const off = gone.has(uid);
          return (
            <div key={uid} className={`fs-item ${off ? 'off' : ''}`}>
              <div
                className="fs-card"
                onClick={() =>
                  setGone((g) => {
                    const n = new Set(g);
                    if (n.has(uid)) n.delete(uid);
                    else n.add(uid);
                    return n;
                  })
                }
              >
                <CardView c={card(inst.defId)} att={s.attunement} />
                {off && <div className="fs-x">Discard</div>}
              </div>
              <div className="fs-arrows">
                <button className="btn tiny" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move earlier">
                  ◀
                </button>
                <button className="btn tiny" disabled={i === order.length - 1} onClick={() => move(i, 1)} aria-label="Move later">
                  ▶
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <button
        className="btn play wide"
        onClick={() => {
          sfx.tap();
          onDone(
            order.filter((u) => gone.has(u)),
            order.filter((u) => !gone.has(u)),
          );
        }}
      >
        Done
      </button>
    </Sheet>
  );
}

function InfoSheet({ s, info, onClose }: { s: CombatState; info: Info; onClose: () => void }) {
  if (info.kind === 'enemy') {
    const e = s.enemies.find((x) => x.uid === info.uid);
    if (!e) return null;
    const def = getEnemy(ctx.content, e.defId);
    const it = intentOf(s, ctx, e);
    const sf = isSteadfast(def);
    const st = Object.entries(e.status).filter(([, v]) => (v ?? 0) > 0) as [StatusId, number][];
    return (
      <Sheet title={def.name} subtitle={`${def.tier === 'normal' ? 'Enemy' : def.tier === 'elite' ? 'Dread' : 'Boss'} · ${Math.max(0, e.hp)}/${e.maxHp} HP${e.block ? ` · ${e.block} Block` : ''}`} onClose={onClose}>
        <div className="info-block">
          <h4>Next: {it.name}</h4>
          {describeIntent(it, e.stalled && sf).map((l) => (
            <p key={l}>{l}</p>
          ))}
        </div>
        {sf && (
          <div className="info-block">
            <h4>Steadfast</h4>
            <p>Stall halves its next attack instead of skipping it.</p>
          </div>
        )}
        {st.map(([k, v]) => (
          <div className="info-block row" key={k}>
            <StatusIcon status={k} size={18} />
            <p>
              <b>{STATUS_INFO[k]?.name}</b> {STATUS_INFO[k]?.text(v)}
            </p>
          </div>
        ))}
      </Sheet>
    );
  }
  if (info.kind === 'status') {
    const si = STATUS_INFO[info.status];
    return (
      <Sheet title={si?.name ?? info.status} onClose={onClose}>
        <p className="info-p">{si?.text(info.n)}</p>
      </Sheet>
    );
  }
  if (info.kind === 'crystals') {
    return (
      <Sheet title={`Crystals: ${s.crystals?.length ?? 0}`} subtitle="Prototype mana" onClose={onClose}>
        <div className="info-block">
          <p>
            {s.wheelHours
              ? `You get ${s.maxEnergy} crystals each turn: ${s.crystals?.filter((h) => h === s.wheelHours![0]).length ?? 0} ${colorDef(s.wheelHours[0]!)?.name} (major), the rest ${colorDef(s.wheelHours[1] ?? s.wheelHours[0]!)?.name} (minor).`
              : `You get ${s.maxEnergy} crystals each turn. Their Hours follow your deck.`}
          </p>
          <p>A card's Hour pips must be paid with crystals of that Hour. The rest of its cost takes any crystal. Basic cards need no pip.</p>
          <p>Missing an Hour? Pay that pip with 2 crystals of any Hour instead.</p>
          {s.gift && GIFTS[s.gift] && (
            <p>
              <b>{GIFTS[s.gift]!.name}</b> ({colorDef(s.gift)?.name} major): {GIFTS[s.gift]!.text}
            </p>
          )}
        </div>
      </Sheet>
    );
  }
  if (info.kind === 'charge') {
    const cd = colorDef(info.color);
    const QUIRK: Record<string, string> = {
      chargePerWisp: 'Gain 1 Charge per Wisp at the start of your turn.',
      chargeToDamage: 'At end of turn, every 2 unspent Charge deal 1 damage to the front enemy.',
      hpForCharge: 'Riders can take 2 HP for each missing Charge.',
      chargePersists: 'Kept between turns (max 6).',
      chargeToBlock: 'At end of turn, every 2 unspent Charge give 1 Block.',
    };
    return (
      <Sheet title={`${cd?.name} Charge: ${s.charge[info.color] ?? 0}`} subtitle={cd?.fantasy} onClose={onClose}>
        <div className="info-block">
          <p>Each {cd?.name} card you play gives 1 Charge. Riders spend it. {cd?.quirk === 'chargePersists' ? 'Kept between turns.' : 'Empties at end of turn.'}</p>
        </div>
        {cd && (
          <div className="info-block">
            <h4>{cd.name} bonus</h4>
            <p>{QUIRK[cd.quirk]}</p>
          </div>
        )}
        <div className="info-block">
          <h4>Attunement: {s.attunement[info.color] ?? 0}</h4>
          <p>{cd?.name} cards need this much to play. Each {cd?.name} common in your deck adds 1, each rare 2.</p>
        </div>
      </Sheet>
    );
  }
  const pile = info.which === 'draw' ? s.drawPile : info.which === 'discard' ? s.discardPile : s.fadedPile;
  // The draw pile is shown sorted so its order stays secret.
  const ids = [...pile.map((c) => c.defId)];
  if (info.which === 'draw') ids.sort();
  return (
    <Sheet
      title={`${info.which === 'draw' ? 'Draw pile' : info.which === 'discard' ? 'Discard pile' : 'Faded'} (${pile.length})`}
      subtitle={info.which === 'draw' ? 'Not in draw order.' : undefined}
      onClose={onClose}
    >
      <div className="card-grid">
        {ids.map((id, i) => (
          <CardView key={i} c={card(id)} att={s.attunement} />
        ))}
        {!ids.length && <p className="info-p dim">Empty.</p>}
      </div>
    </Sheet>
  );
}
