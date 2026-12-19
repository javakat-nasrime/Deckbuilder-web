/**
 * Comic noir scenery, one set piece per act. The background stays dim and
 * colourless on purpose: saturated colour is reserved for things the player
 * taps or needs to read. Only the lantern's warm light pool is coloured.
 */
import { memo, type ReactNode } from 'react';

const FAR = '#0e0b13';
const MID = '#120e18';
const LINE = '#221d2c';

function Clockwork() {
  const ticks = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return <path key={i} d={`M${270 + Math.cos(a) * 150} ${200 + Math.sin(a) * 150} L${270 + Math.cos(a) * 166} ${200 + Math.sin(a) * 166}`} />;
  });
  return (
    <>
      <circle cx="270" cy="200" r="175" fill={FAR} />
      <circle cx="270" cy="200" r="138" fill="none" stroke={LINE} strokeWidth="3" />
      <g stroke="#1b1724" strokeWidth="6">{ticks}</g>
      <path d="M95 140 A175 175 0 0 1 290 26" fill="none" stroke="#2c2638" strokeWidth="3" />
      <g transform="translate(46 90)">
        <circle r="52" fill={MID} stroke="#000" strokeWidth="3" />
        <circle r="52" fill="none" stroke={LINE} strokeWidth="2" strokeDasharray="14 10" />
        <circle r="18" fill="#07050a" />
      </g>
    </>
  );
}

function Fields() {
  return (
    <>
      <circle cx="300" cy="110" r="40" fill={FAR} stroke={LINE} strokeWidth="2" />
      {[40, 130, 330].map((x, i) => (
        <g key={x} fill={MID} stroke="#000" strokeWidth="2">
          <rect x={x} y={250 - i * 10} width="5" height="130" />
          <path d={`M${x - 12} ${250 - i * 10} h29 l-6 -22 h-17z`} />
        </g>
      ))}
    </>
  );
}

function City() {
  return (
    <>
      <path d="M0 330 h30 v-60 h20 v-20 h10 v20 h20 v80 h20 v-110 l15 -20 l15 20 v110 h25 v-50 h30 v-40 h12 v40 h18 v70 h30 v-90 h10 l10 -16 l10 16 v90 h25 v-60 h40 v60 h20 V500 H0Z" fill={FAR} stroke={LINE} strokeWidth="2" />
      <g fill={MID} stroke="#000" strokeWidth="2">
        <rect x="250" y="150" width="44" height="220" />
        <path d="M244 150 h56 l-28 -40z" />
        <circle cx="272" cy="186" r="15" fill="#07050a" stroke={LINE} />
      </g>
    </>
  );
}

function Gnomon() {
  return (
    <>
      <path d="M0 380 L120 240 L170 280 L230 190 L300 270 L340 250 L400 310 V500 H0Z" fill={FAR} stroke={LINE} strokeWidth="2" />
      <path d="M200 110 L216 350 H184Z" fill={MID} stroke="#000" strokeWidth="2" />
    </>
  );
}

const SETS: Record<number, () => ReactNode> = { 1: Fields, 2: City, 3: Gnomon };

export const Backdrop = memo(function Backdrop({ act, light = true }: { act: number; light?: boolean }) {
  const Set = SETS[act] ?? Fields;
  return (
    <svg className="backdrop" viewBox="0 0 400 500" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <rect width="400" height="500" fill="#07050a" />
      <g stroke="#120e18" strokeWidth="2">
        <path d="M-20 260 L240 0 M-20 360 L340 0 M260 520 L420 360" />
      </g>
      <Clockwork />
      <Set />
      <polygon points="0,400 400,350 400,500 0,500" fill="#0c0a10" />
      <path d="M0 400 L400 350" stroke={LINE} strokeWidth="2" />
      <g stroke="#000" strokeWidth="3">
        <path d="M0 450 L400 400 M60 392 L30 500 M180 377 L190 500 M300 362 L350 500" />
      </g>
      {light && (
        <g fill="#ffb21e">
          <ellipse cx="80" cy="420" rx="170" ry="90" opacity="0.06" />
          <ellipse cx="80" cy="420" rx="105" ry="56" opacity="0.07" />
          <ellipse cx="80" cy="420" rx="50" ry="28" opacity="0.09" />
        </g>
      )}
      <polygon points="0,0 70,0 0,110" fill="#000" opacity="0.6" />
    </svg>
  );
});

/** One cel-shaded part: rim colour peeking out along one edge, black ink outline. */
function Part({ d, base, rim, dx = -4, dy = 4, shadow }: { d: string; base: string; rim?: string; dx?: number; dy?: number; shadow?: string }) {
  const id = `p${hashStr(d)}`;
  return (
    <g>
      <clipPath id={id}>
        <path d={d} />
      </clipPath>
      {rim && <path d={d} fill={rim} />}
      <g clipPath={`url(#${id})`}>
        <path d={d} fill={base} transform={rim ? `translate(${dx} ${dy})` : undefined} />
        {shadow && <path d={shadow} fill="#000" opacity="0.55" />}
      </g>
      <path d={d} fill="none" stroke="#050304" strokeWidth="3.5" strokeLinejoin="round" />
    </g>
  );
}

function hashStr(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

const AMB = '#ffb21e';
const MAG = '#ff2d6f';

/** The Lamplighter: hooded, lantern raised, rim-lit by its own light. */
export const Lamplighter = memo(function Lamplighter({ glow }: { glow: string }) {
  return (
    <svg className="hero-art" viewBox="-6 0 200 270" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <circle cx="170" cy="74" r="34" fill={glow} opacity="0.22" className="lantern-glow" />
      <path d="M10 262 L196 262 L170 250 L30 250 Z" fill="#000" opacity="0.7" />
      <Part d="M96 40 L182 14 L184 20 L98 48 Z" base="#3a2414" rim={AMB} dx={0} dy={3} />
      <Part d="M60 228 L54 262 L84 262 L86 230 Z M104 230 L112 262 L140 262 L128 226 Z" base="#14101a" rim={MAG} dx={3} dy={0} />
      <Part d="M52 104 C40 150 28 200 22 240 L150 240 C142 200 130 150 120 104 Z" base="#16323a" rim={AMB} dx={-5} dy={0} shadow="M22 240 L52 104 L80 104 L74 240 Z" />
      <Part d="M112 120 C134 104 156 70 168 40 L178 46 C168 80 146 116 120 136 Z" base="#16323a" rim={AMB} dx={-3} dy={2} />
      <Part d="M44 96 C64 110 106 110 126 96 L124 122 C104 130 66 130 46 122 Z" base="#b0141e" rim={AMB} dx={-3} dy={0} />
      <Part d="M48 118 C30 140 16 150 0 152 L12 132 C22 128 34 118 42 108 Z" base="#b0141e" rim={MAG} dx={3} dy={0} />
      <Part d="M34 100 C28 56 50 26 86 22 C120 26 136 56 130 100 C112 110 52 110 34 100 Z" base="#1c1630" rim={MAG} dx={4} dy={2} shadow="M34 100 C28 56 50 26 70 24 L66 106 Z" />
      <Part d="M62 92 C60 66 70 52 88 52 C106 52 118 66 116 92 C104 98 74 98 62 92 Z" base="#060405" rim={AMB} dx={-3} dy={0} />
      <path d="M98 76 L110 74" stroke={AMB} strokeWidth="3" strokeLinecap="round" />
      <path d="M170 40 L170 52" stroke="#050304" strokeWidth="3.5" />
      <polygon points="158,52 182,52 188,64 186,92 154,92 152,64" fill="#ffe08a" stroke="#050304" strokeWidth="4" strokeLinejoin="round" />
      <path d="M170 60 C164 70 164 80 170 86 C176 80 176 70 170 60 Z" fill="#fff6d8" className="flicker" />
      <path d="M150 92 L190 92 L184 102 L156 102 Z" fill="#14101a" stroke="#050304" strokeWidth="3.5" strokeLinejoin="round" />
    </svg>
  );
});
