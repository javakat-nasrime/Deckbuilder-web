/**
 * The combat screen. Mobile portrait layout:
 *   battlefield (enemies, intents, hero, Wisps)
 *   mana row (Energy, Charge, piles, End turn)
 *   hand (tap to select, tap an enemy to target; or drag a card up)
 */
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { getEnemy } from '../../engine/content.js';
import {
  aliveEnemies,
  canChannel,
  checkPlay,
  incomingDamage,
  intentOf,
  isSteadfast,
  riderPayment,
  type IntentSummary,
} from '../../engine/combat.js';
import { isTargeted } from '../../engine/content.js';
import type { CardInstance, CombatAction, CombatState, EnemyState, Fighter, StatusId } from '../../engine/types.js';
import { buzz, sfx } from '../audio.js';
import { Backdrop, Lamplighter } from '../components/Backdrop.js';
import { CardView } from '../components/Card.js';
import { EnemyArt } from '../components/EnemyArt.js';
import { HourGlyph, ShieldIcon, StatusIcon, STATUS_INFO, SwirlIcon, SwordIcon, UpIcon, ZzzIcon } from '../components/Icons.js';
import { card, colorDef, colorHex, ctx } from '../game.js';
import { cardKeywords, KEYWORDS } from '../text.js';
import { Sheet } from '../components/Sheet.js';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------
// Floating numbers
// ---------------------------------------------------------------------------

interface Floater {
  id: number;
  text: string;
  kind: 'dmg' | 'block' | 'heal' | 'status';
}
let floaterId = 1;

/** Spawns floating numbers when a fighter's HP or Block changes. */
function useFloaters(f: Pick<Fighter, 'hp' | 'block'>, onHurt?: (n: number) => void) {
  const prev = useRef({ hp: f.hp, block: f.block });
  const [items, setItems] = useState<Floater[]>([]);
  const [shake, setShake] = useState(0);
  useEffect(() => {
    const p = prev.current;
    const add: Floater[] = [];
    const dh = f.hp - p.hp;
    const db = f.block - p.block;
    if (dh < 0) add.push({ id: floaterId++, text: `${dh}`, kind: 'dmg' });
    if (dh > 0) add.push({ id: floaterId++, text: `+${dh}`, kind: 'heal' });
    if (db > 0) add.push({ id: floaterId++, text: `+${db}`, kind: 'block' });
    if (dh < 0) setShake((s) => s + 1);
    if (dh < 0) onHurt?.(-dh);
    prev.current = { hp: f.hp, block: f.block };
    if (add.length) {
      setItems((xs) => [...xs, ...add]);
      const ids = add.map((a) => a.id);
      setTimeout(() => setItems((xs) => xs.filter((x) => !ids.includes(x.id))), 1100);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.hp, f.block]);
  return { items, shake };
}

function Floaters({ items }: { items: Floater[] }) {
  return (
    <div className="floaters">
      {items.map((x, i) => (
        <span key={x.id} className={`floater ${x.kind}`} style={{ ['--i' as string]: i }}>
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
      <div className="hp-fill" style={{ width: `${pct * 100}%` }} />
      <div className="hp-text">
        {Math.max(0, f.hp)}/{f.maxHp}
      </div>
      {f.block > 0 && (
        <div className="block-badge">
          <ShieldIcon size={big ? 22 : 18} color="#8fb4ff" />
          <span>{f.block}</span>
        </div>
      )}
    </div>
  );
}

function IntentBubble({ it }: { it: IntentSummary }) {
  if (it.skipped)
    return (
      <div className="intent skipped">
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
  return <div className={`intent ${it.hits > 0 ? 'attack' : ''}`}>{parts}</div>;
}

function describeIntent(it: IntentSummary, steadfastStall: boolean): string[] {
  if (it.skipped) return ['Stalled: it skips this action.'];
  const out: string[] = [];
  if (it.hits > 0) {
    const who = it.area ? 'you and every Wisp' : 'you';
    out.push(`Attacks ${who} for ${it.damage}${it.hits > 1 ? `, ${it.hits} times` : ''}${it.pierce ? ', ignoring Block (Pierce)' : ''}.`);
  }
  if (it.block > 0) out.push(`Gains ${it.block} Block.`);
  if (it.buffs.length) out.push(`Gains ${it.buffs.map((b) => STATUS_INFO[b]?.name ?? b).join(', ')}.`);
  if (it.debuffs.length) out.push(`Applies ${it.debuffs.map((b) => STATUS_INFO[b]?.name ?? b).join(', ')} to you.`);
  if (steadfastStall) out.push('Stalled, but Steadfast: this action deals half damage.');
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
  lunging: boolean;
  onTap: (e: EnemyState) => void;
}) {
  const def = getEnemy(ctx.content, e.defId);
  const it = intentOf(s, ctx, e);
  const { items, shake } = useFloaters(e, () => sfx.hit());
  const dead = e.hp <= 0;
  return (
    <div
      className={`enemy tier-${def.tier} ${targetable && !dead ? 'targetable' : ''} ${dead ? 'dead' : ''} ${lunging ? 'lunge' : ''}`}
      data-enemy={e.uid}
      onClick={() => !dead && onTap(e)}
    >
      {!dead && <IntentBubble it={it} />}
      <div className={`enemy-body ${shake ? `shake-${shake % 2}` : ''}`} key={shake}>
        <EnemyArt id={e.defId} />
        {e.stalled && !dead && <div className="stalled-tag">Stalled</div>}
      </div>
      {!dead && (
        <>
          <div className="enemy-name">{def.name}</div>
          <HpBar f={e} />
          <Statuses status={e.status} onTap={() => onTap(e)} />
        </>
      )}
      <Floaters items={items} />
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

type Info = { kind: 'enemy'; uid: number } | { kind: 'status'; status: StatusId; n: number } | { kind: 'charge'; color: string } | { kind: 'pile'; which: 'draw' | 'discard' | 'faded' };

interface Fly {
  id: number;
  defId: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
}

export function Combat({ s, act, colors, onAction, frozen }: CombatProps) {
  const [sel, setSel] = useState<number | null>(null);
  const [rider, setRider] = useState(true);
  const [info, setInfo] = useState<Info | null>(null);
  const [busy, setBusy] = useState(false);
  const [lunge, setLunge] = useState<number | null>(null);
  const [wispStrike, setWispStrike] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [fly, setFly] = useState<Fly[]>([]);
  const [drag, setDrag] = useState<{ uid: number; x: number; y: number; over: number | 'field' | null } | null>(null);
  const handRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const pointer = useRef<{ uid: number; x0: number; y0: number; dragging: boolean } | null>(null);
  const locked = frozen || busy || s.phase !== 'player';

  const selInst = s.hand.find((c) => c.uid === sel) ?? null;
  const selCard = selInst ? card(selInst.defId) : null;
  const selPay = selCard ? riderPayment(s, ctx, selCard) : null;

  // Deselect when the selected card leaves the hand.
  useEffect(() => {
    if (sel !== null && !s.hand.some((c) => c.uid === sel)) setSel(null);
  }, [s.hand, sel]);

  // Turn banner.
  const lastTurn = useRef(s.turn);
  useEffect(() => {
    if (s.turn !== lastTurn.current && s.phase === 'player') {
      lastTurn.current = s.turn;
      setBanner(`Turn ${s.turn}`);
      sfx.turn();
      const t = setTimeout(() => setBanner(null), 900);
      return () => clearTimeout(t);
    }
  }, [s.turn, s.phase]);

  const player = useFloaters(s.player, (n) => {
    sfx.hurt();
    buzz(n >= 10 ? 60 : 25);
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

  const flyFrom = (uid: number, target?: number) => {
    const el = handRef.current?.querySelector<HTMLElement>(`[data-uid="${uid}"]`);
    const inst = s.hand.find((c) => c.uid === uid);
    if (!el || !inst) return;
    const r = el.getBoundingClientRect();
    const tEl = target !== undefined ? fieldRef.current?.querySelector<HTMLElement>(`[data-enemy="${target}"]`) : fieldRef.current;
    const tr = tEl?.getBoundingClientRect();
    const tx = tr ? tr.left + tr.width / 2 : window.innerWidth / 2;
    const ty = tr ? tr.top + tr.height * (target !== undefined ? 0.5 : 0.6) : window.innerHeight / 3;
    const f: Fly = { id: floaterId++, defId: inst.defId, x: r.left, y: r.top, dx: tx - (r.left + r.width / 2), dy: ty - (r.top + r.height / 2) };
    setFly((xs) => [...xs, f]);
    setTimeout(() => setFly((xs) => xs.filter((x) => x.id !== f.id)), 450);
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
    onAction({ type: 'play', uid, target: isTargeted(c) ? tgt : undefined, useCharge });
  };

  const channel = (uid: number, mode: 'charge' | 'draw') => {
    if (locked) return;
    sfx.card();
    setSel(null);
    onAction({ type: 'channel', uid, mode });
  };

  const endTurn = async () => {
    if (locked) return;
    setSel(null);
    setBusy(true);
    if (s.wisps.length) {
      setWispStrike(true);
      await wait(380);
      setWispStrike(false);
    }
    setBanner('Night moves');
    sfx.enemyTurn();
    await wait(450);
    for (const e of aliveEnemies(s)) {
      const it = intentOf(s, ctx, e);
      if (it.skipped) continue;
      setLunge(e.uid);
      await wait(320);
    }
    setLunge(null);
    setBanner(null);
    onAction({ type: 'endTurn' });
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

  return (
    <div className={`combat ${targeting || (drag && drag.over !== null) ? 'is-targeting' : ''}`}>
      <div className="field" ref={fieldRef} onClick={() => sel !== null && !targeting && setSel(null)}>
        <Backdrop act={act} />
        <div className={`enemies n${s.enemies.length}`}>
          {s.enemies.map((e) => (
            <EnemyView
              key={e.uid}
              s={s}
              e={e}
              targetable={targeting || (!!drag && drag.over === e.uid)}
              lunging={lunge === e.uid}
              onTap={onEnemyTap}
            />
          ))}
        </div>
        <div className="hero-row">
          <div className={`hero ${player.shake ? `shake-${player.shake % 2}` : ''}`} key={`h${player.shake}`}>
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
        {banner && <div className="banner">{banner}</div>}
      </div>

      <div className="mana-row">
        <div className={`energy ${s.energy === 0 ? 'empty' : ''}`}>
          <span className="e-num">{s.energy}</span>
          <span className="e-max">/{s.maxEnergy}</span>
        </div>
        <div className="charges">
          {shownColors.map((c) => (
            <ChargeOrb key={c} color={c} n={s.charge[c] ?? 0} wisps={s.wisps.length} onTap={() => setInfo({ kind: 'charge', color: c })} />
          ))}
        </div>
        <div className="piles">
          <button className="pile" onClick={() => setInfo({ kind: 'pile', which: 'draw' })} aria-label="Draw pile">
            <span className="pile-n">{s.drawPile.length}</span>
            <span className="pile-l">Draw</span>
          </button>
          <button className="pile" onClick={() => setInfo({ kind: 'pile', which: 'discard' })} aria-label="Discard pile">
            <span className="pile-n">{s.discardPile.length}</span>
            <span className="pile-l">Discard</span>
          </button>
        </div>
        <button className="end-turn" disabled={locked} onClick={endTurn}>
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
          sel={sel}
          dragUid={drag?.uid ?? null}
          locked={locked}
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
      {fly.map((f) => (
        <div key={f.id} className="fly-card" style={{ left: f.x, top: f.y, ['--dx' as string]: `${f.dx}px`, ['--dy' as string]: `${f.dy}px` }}>
          <CardView c={card(f.defId)} />
        </div>
      ))}

      {s.pending && !frozen && <ForeseeSheet s={s} onDone={(discard, top) => onAction({ type: 'foresee', discard, top })} />}
      {info && <InfoSheet s={s} info={info} onClose={() => setInfo(null)} />}
    </div>
  );
}

/** Playable apart from target choice. */
function checkPlayLoose(s: CombatState, inst: CardInstance): boolean {
  const c = card(inst.defId);
  const t = isTargeted(c) ? aliveEnemies(s)[0]?.uid : undefined;
  return checkPlay(s, ctx, inst.uid, t).ok;
}

function ChargeOrb({ color, n, wisps, onTap }: { color: string; n: number; wisps: number; onTap: () => void }) {
  const quirk = colorDef(color)?.quirk;
  let hint = '';
  if (quirk === 'chargeToDamage' && n > 0) hint = `${n} dmg`;
  if (quirk === 'chargeToBlock' && n > 0) hint = `${n} blk`;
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
  sel,
  dragUid,
  locked,
  onDown,
  onMove,
  onUp,
}: {
  s: CombatState;
  sel: number | null;
  dragUid: number | null;
  locked: boolean;
  onDown: (e: RPointerEvent, inst: CardInstance) => void;
  onMove: (e: RPointerEvent) => void;
  onUp: (e: RPointerEvent) => void;
}) {
  const n = s.hand.length;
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
  const avail = w - 16 - cardW;
  const step = n > 1 ? Math.min(cardW * 0.92, avail / (n - 1)) : 0;
  const total = step * (n - 1) + cardW;
  const left0 = (w - total) / 2;
  const mid = (n - 1) / 2;
  return (
    <div className="hand" ref={ref} style={{ ['--cw' as string]: `${cardW}px` }}>
      {s.hand.map((inst, i) => {
        const c = card(inst.defId);
        const off = i - mid;
        const selected = inst.uid === sel && dragUid !== inst.uid;
        const playable = !locked && checkPlayLoose(s, inst);
        const pay = riderPayment(s, ctx, c);
        const rot = selected ? 0 : off * (n > 6 ? 3 : 4.5);
        const y = selected ? -56 : Math.min(14, Math.abs(off) ** 2 * arc);
        const left = selected ? (w - cardW) / 2 : left0 + i * step;
        return (
          <div
            key={inst.uid}
            data-uid={inst.uid}
            className={`hand-card ${selected ? 'selected' : ''} ${playable ? 'playable' : ''} ${dragUid === inst.uid ? 'dragging' : ''}`}
            style={{
              left,
              transform: `translateY(${y}px) rotate(${rot}deg) scale(${selected ? 1.32 : 1})`,
              zIndex: selected ? 50 : 10 + i,
            }}
            onPointerDown={(e) => onDown(e, inst)}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            <CardView c={c} att={s.attunement} energy={s.energy} riderReady={!!pay && pay.hp === 0} />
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
      .map(([col, v]) => `${colorDef(col)?.name} ${v} (you have ${s.attunement[col] ?? 0})`)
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
          <div className="ab-note dim">Channel already used this turn.</div>
        )}
      </div>
    );
  }
  const reason = !chk.ok
    ? chk.reason === 'energy'
      ? `Needs ${c.cost} Energy`
      : chk.reason === 'toll'
        ? `Toll ${c.toll} would be fatal`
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
              ? `Use rider: ${pay.charge} Charge + ${pay.hp} HP`
              : `Use rider: spend ${pay.charge} Charge`
            : `Rider needs ${c.charge.cost} ${colorDef(c.charge.color)?.name} Charge (have ${s.charge[c.charge.color] ?? 0})`}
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
    <Sheet title={`Foresee ${p.cards.length}`} subtitle="Tap a card to discard it. Order: left is drawn first." onClose={null}>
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
      <Sheet title={def.name} subtitle={`${def.tier === 'normal' ? 'Creature' : def.tier === 'elite' ? 'Dread' : 'Boss'} · ${Math.max(0, e.hp)}/${e.maxHp} HP${e.block ? ` · ${e.block} Block` : ''}`} onClose={onClose}>
        <div className="info-block">
          <h4>Next: {it.name}</h4>
          {describeIntent(it, e.stalled && sf).map((l) => (
            <p key={l}>{l}</p>
          ))}
        </div>
        {sf && (
          <div className="info-block">
            <h4>Steadfast</h4>
            <p>Stall halves the damage of its next action instead of skipping it.</p>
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
  if (info.kind === 'charge') {
    const cd = colorDef(info.color);
    const QUIRK: Record<string, string> = {
      chargePerWisp: 'At the start of your turn, gain 1 Dawn Charge per Wisp.',
      chargeToDamage: 'At the end of your turn, each unspent Noon Charge deals 1 damage to the front enemy.',
      hpForCharge: 'When paying a Gloam rider, 2 HP can stand in for each missing Charge.',
      chargePersists: 'Midnight Charge does not empty at the end of your turn (max 6).',
      chargeToBlock: 'At the end of your turn, each unspent Vigil Charge gives 1 Block.',
    };
    return (
      <Sheet title={`${cd?.name} Charge: ${s.charge[info.color] ?? 0}`} subtitle={cd?.fantasy} onClose={onClose}>
        <div className="info-block">
          <p>Each {cd?.name} card you play adds 1 {cd?.name} Charge. Riders on cards spend it. Unless a rule keeps it, Charge empties at the end of your turn.</p>
        </div>
        {cd && (
          <div className="info-block">
            <h4>{cd.name}'s rule</h4>
            <p>{QUIRK[cd.quirk]}</p>
          </div>
        )}
        <div className="info-block">
          <h4>Attunement: {s.attunement[info.color] ?? 0}</h4>
          <p>Cards need this much {cd?.name} Attunement to be played. It comes from the {cd?.name} cards in your deck: commons give 1, rares 2.</p>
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
      subtitle={info.which === 'draw' ? 'Shown in no particular order.' : undefined}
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
