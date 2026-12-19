/**
 * Procedural cut-paper vignettes for cards. Each card gets a seeded scene
 * (sky, glow, layered paper hills) and a motif picked from what it does.
 * Everything is generated here, so there are no third-party image assets.
 */
import { memo } from 'react';
import type { CardDef, Effect } from '../../engine/types.js';
import { colorHex } from '../game.js';

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function rng(seed: number) {
  let a = seed || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mix(hex: string, to: string, t: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const a = p(hex);
  const b = p(to);
  return `#${a.map((v, i) => Math.round(v + ((b[i] as number) - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

type Motif = 'wisp' | 'eye' | 'clock' | 'drip' | 'heart' | 'star' | 'sun' | 'sweep' | 'slashes' | 'blade' | 'shield' | 'lantern' | 'riposte' | 'hourglass' | 'prism' | 'cards' | 'sprout';

function flat(effs: readonly Effect[]): Effect[] {
  return effs.flatMap((e) => (e.type === 'if' ? [e, ...flat(e.effects)] : [e]));
}

export function motifOf(c: CardDef): Motif {
  const e = flat([...c.effects, ...(c.charge?.effects ?? [])]);
  const has = (t: Effect['type']) => e.some((x) => x.type === t);
  const status = (s: string) => e.some((x) => x.type === 'status' && x.status === s);
  if (c.colors.length === 0) return c.effects.some((x) => x.type === 'damage') ? 'prism' : 'cards';
  if (c.type === 'power') return status('wispGrowth') ? 'sprout' : 'sun';
  if (has('summon')) return 'wisp';
  if (has('growWisps')) return 'sprout';
  if (has('stall')) return 'clock';
  if (has('foresee')) return 'eye';
  if (status('riposte')) return 'riposte';
  if (status('ward')) return 'lantern';
  if (has('heal')) return 'heart';
  const dmg = c.effects.find((x) => x.type === 'damage');
  if (dmg && dmg.type === 'damage') {
    if (dmg.target === 'allFoes') return 'sweep';
    if ((dmg.times ?? 1) > 1) return 'slashes';
    if (c.toll) return 'hourglass';
    return 'blade';
  }
  if (status('wither')) return 'drip';
  if (has('draw') || has('energy')) return c.toll ? 'hourglass' : 'cards';
  if (has('block')) return 'shield';
  return 'star';
}

const INK = '#0b1024';

function MotifShape({ m, glow }: { m: Motif; glow: string }) {
  switch (m) {
    case 'wisp':
      return (
        <g>
          <path d="M50 22 c-9 0 -13 8 -11 15 c2 6 7 9 11 16 c4 -7 9 -10 11 -16 c2 -7 -2 -15 -11 -15z" fill={INK} />
          <circle cx="50" cy="35" r="6.5" fill={glow} />
          <circle cx="50" cy="35" r="3" fill="#fff" />
          <circle cx="33" cy="30" r="2.2" fill={glow} />
          <circle cx="68" cy="27" r="1.8" fill={glow} />
          <circle cx="63" cy="44" r="1.4" fill={glow} />
        </g>
      );
    case 'sprout':
      return (
        <g fill={INK}>
          <rect x="48.5" y="30" width="3" height="24" />
          <path d="M50 34 c-12 0 -17 -7 -17 -15 c10 0 17 5 17 15z" />
          <path d="M50 40 c10 0 16 -5 16 -13 c-9 0 -16 4 -16 13z" />
          <circle cx="40" cy="22" r="1.6" fill={glow} />
          <circle cx="62" cy="29" r="1.6" fill={glow} />
        </g>
      );
    case 'eye':
      return (
        <g>
          <path d="M26 36 Q50 14 74 36 Q50 58 26 36z" fill={INK} />
          <circle cx="50" cy="36" r="8.5" fill={glow} />
          <path d="M53 30 a6.5 6.5 0 1 0 2.5 10 a5 5 0 1 1 -2.5 -10z" fill={INK} />
        </g>
      );
    case 'clock':
      return (
        <g>
          <circle cx="50" cy="35" r="16" fill={INK} />
          <circle cx="50" cy="35" r="12.5" fill="none" stroke={glow} strokeWidth="1.5" />
          <path d="M50 35 V25 M50 35 L57 39" stroke={glow} strokeWidth="2.2" strokeLinecap="round" />
          <rect x="47" y="15" width="6" height="4" rx="1" fill={INK} />
        </g>
      );
    case 'drip':
      return (
        <g fill={INK}>
          <path d="M36 18 c4 7 7 11 7 15 a7 7 0 0 1 -14 0 c0 -4 3 -8 7 -15z" />
          <path d="M58 22 c5 9 9 14 9 19 a9 9 0 0 1 -18 0 c0 -5 4 -10 9 -19z" />
          <circle cx="58" cy="42" r="2.4" fill={glow} />
        </g>
      );
    case 'heart':
      return (
        <g>
          <path d="M50 52 C34 41 30 34 30 27 a9.5 9.5 0 0 1 20 -3 a9.5 9.5 0 0 1 20 3 C70 34 66 41 50 52z" fill={INK} />
          <path d="M50 44 c-5 -4 -8 -7 -8 -11 a4 4 0 0 1 8 -1 a4 4 0 0 1 8 1 c0 4 -3 7 -8 11z" fill={glow} />
        </g>
      );
    case 'sun':
      return (
        <g>
          <g fill={INK}>
            {Array.from({ length: 12 }, (_, i) => (
              <path key={i} d="M50 13 l3 9 h-6z" transform={`rotate(${i * 30} 50 35)`} />
            ))}
            <circle cx="50" cy="35" r="12" />
          </g>
          <circle cx="50" cy="35" r="6" fill={glow} />
        </g>
      );
    case 'star':
      return (
        <g>
          <path d="M50 16 l5 13 l14 1 l-11 9 l4 14 l-12 -8 l-12 8 l4 -14 l-11 -9 l14 -1z" fill={INK} />
          <circle cx="50" cy="35" r="3" fill={glow} />
        </g>
      );
    case 'sweep':
      return (
        <g fill={INK}>
          <path d="M20 46 Q50 6 82 30 Q52 20 26 50z" />
          <path d="M30 52 Q55 26 80 40 Q56 36 34 56z" opacity="0.85" />
          <circle cx="78" cy="31" r="2" fill={glow} />
        </g>
      );
    case 'slashes':
      return (
        <g fill={INK}>
          {[0, 1, 2].map((i) => (
            <path key={i} d={`M${30 + i * 13} 52 L${44 + i * 13} 16 L${47 + i * 13} 17 L${34 + i * 13} 53z`} />
          ))}
          <circle cx="47" cy="16" r="1.8" fill={glow} />
          <circle cx="60" cy="16" r="1.8" fill={glow} />
          <circle cx="73" cy="16" r="1.8" fill={glow} />
        </g>
      );
    case 'blade':
      return (
        <g>
          <path d="M66 14 L70 18 L44 44 L40 40z" fill={INK} />
          <path d="M33 39 L45 51 L42 54 L39 51 L33 57 L29 53 L35 47 L32 44z" fill={INK} />
          <path d="M66 14 L70 18 L68 20 L64 16z" fill={glow} />
        </g>
      );
    case 'shield':
      return (
        <g>
          <path d="M50 15 L67 21 V33 c0 10 -7 17 -17 21 c-10 -4 -17 -11 -17 -21 V21z" fill={INK} />
          <path d="M50 22 L60 26 V33 c0 6 -4 10 -10 13 z" fill={glow} opacity="0.85" />
        </g>
      );
    case 'lantern':
      return (
        <g>
          <g fill={INK}>
            <rect x="46" y="12" width="8" height="4" rx="1" />
            <path d="M40 17 H60 L57 22 H43z" />
            <rect x="42" y="22" width="2.4" height="22" />
            <rect x="55.6" y="22" width="2.4" height="22" />
            <path d="M40 44 H60 L58 50 H42z" />
          </g>
          <path d="M50 26 c-4 5 -4 10 0 14 c4 -4 4 -9 0 -14z" fill={glow} />
        </g>
      );
    case 'riposte':
      return (
        <g fill={INK}>
          <path d="M28 18 L32 14 L64 46 L60 50z" />
          <path d="M72 18 L68 14 L36 46 L40 50z" />
          <circle cx="30" cy="16" r="2" fill={glow} />
          <circle cx="70" cy="16" r="2" fill={glow} />
        </g>
      );
    case 'hourglass':
      return (
        <g>
          <g fill={INK}>
            <rect x="37" y="13" width="26" height="4" rx="1" />
            <rect x="37" y="53" width="26" height="4" rx="1" />
            <path d="M40 17 h20 c0 9 -7 12 -7 18 s7 9 7 18 h-20 c0 -9 7 -12 7 -18 s-7 -9 -7 -18z" />
          </g>
          <path d="M44 50 h12 c-1 -3 -4 -5 -6 -6 c-2 1 -5 3 -6 6z" fill={glow} />
        </g>
      );
    case 'prism':
      return (
        <g>
          <path d="M50 14 L66 48 H34z" fill={INK} />
          {['#EE7FA8', '#F5C451', '#D9553B', '#7B7CF0', '#3CC2B0'].map((c, i) => (
            <path key={c} d={`M58 ${32 + i * 2.6} L90 ${24 + i * 6}`} stroke={c} strokeWidth="2.2" />
          ))}
          <path d="M10 36 L44 34" stroke="#fff" strokeWidth="2" opacity="0.8" />
        </g>
      );
    case 'cards':
      return (
        <g>
          <rect x="34" y="18" width="20" height="28" rx="2.5" fill={INK} transform="rotate(-12 44 32)" />
          <rect x="46" y="18" width="20" height="28" rx="2.5" fill={INK} transform="rotate(10 56 32)" />
          <circle cx="57" cy="32" r="3.5" fill={glow} />
        </g>
      );
  }
}

function hills(r: () => number, y: number, amp: number): string {
  const pts: string[] = [`M0 ${y + (r() - 0.5) * amp}`];
  const n = 3 + Math.floor(r() * 2);
  for (let i = 1; i <= n; i++) {
    const x = (100 / n) * i;
    const cx = x - 100 / n / 2;
    pts.push(`Q${cx.toFixed(1)} ${(y + (r() - 0.6) * amp * 2).toFixed(1)} ${x.toFixed(1)} ${(y + (r() - 0.5) * amp).toFixed(1)}`);
  }
  pts.push('V64 H0Z');
  return pts.join(' ');
}

export const CardArt = memo(function CardArt({ c }: { c: CardDef }) {
  const r = rng(hash(c.id));
  const base = c.colors.length ? colorHex(c.colors[0]) : '#b9c2ff';
  const second = c.colors[1] ? colorHex(c.colors[1]) : base;
  const gid = `ca-${c.id}`;
  const sky1 = mix(base, '#ffffff', 0.35);
  const sky2 = mix(second, '#0F1630', 0.35);
  const glowX = 20 + r() * 60;
  const glowY = 14 + r() * 12;
  const motif = motifOf(c);
  const stars = Array.from({ length: 6 }, () => [r() * 100, r() * 30, 0.4 + r() * 0.8] as const);
  return (
    <svg className="card-art" viewBox="0 0 100 64" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2={c.colors.length > 1 ? '1' : '0'} y2="1">
          <stop offset="0" stopColor={sky1} />
          <stop offset="1" stopColor={sky2} />
        </linearGradient>
        <radialGradient id={`${gid}-g`}>
          <stop offset="0" stopColor="#fffbe8" stopOpacity="0.95" />
          <stop offset="0.4" stopColor={mix(base, '#ffffff', 0.6)} stopOpacity="0.6" />
          <stop offset="1" stopColor={base} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="100" height="64" fill={`url(#${gid})`} />
      {stars.map(([x, y, s], i) => (
        <circle key={i} cx={x} cy={y} r={s} fill="#fff" opacity="0.7" />
      ))}
      <circle cx={glowX} cy={glowY} r="22" fill={`url(#${gid}-g)`} />
      <path d={hills(r, 40, 8)} fill={mix(base, '#0F1630', 0.55)} filter="url(#paper-shadow)" />
      <g filter="url(#paper-shadow)">
        <MotifShape m={motif} glow={mix(base, '#ffffff', 0.45)} />
      </g>
      <path d={hills(r, 52, 6)} fill={mix(second, '#0F1630', 0.72)} filter="url(#paper-shadow)" />
      <path d={hills(r, 60, 4)} fill="#0b1024" />
    </svg>
  );
});
