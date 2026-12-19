/** Layered cut-paper scenery, one per act. */
import { memo } from 'react';

const Stars = ({ n, seed }: { n: number; seed: number }) => {
  let a = seed;
  const r = () => ((a = (a * 16807) % 2147483647) / 2147483647);
  return (
    <g fill="#fff">
      {Array.from({ length: n }, (_, i) => (
        <circle key={i} cx={r() * 400} cy={r() * 260} r={0.4 + r() * 1.2} opacity={0.3 + r() * 0.6} className={i % 5 === 0 ? 'twinkle' : undefined} />
      ))}
    </g>
  );
};

const Moon = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <g>
    <circle cx={x} cy={y} r={r * 3} fill="#cfd8ff" opacity="0.05" />
    <circle cx={x} cy={y} r={r * 1.8} fill="#cfd8ff" opacity="0.07" />
    <circle cx={x} cy={y} r={r} fill="#e9ecff" opacity="0.9" />
    <circle cx={x + r * 0.45} cy={y - r * 0.2} r={r * 0.92} fill="#0d1430" />
  </g>
);

function Fields() {
  return (
    <>
      <Moon x={300} y={110} r={16} />
      <path d="M0 330 Q60 300 120 320 T240 310 T400 300 V700 H0Z" fill="#17204a" filter="url(#paper-shadow)" />
      {[60, 140, 300].map((x, i) => (
        <g key={x} fill="#0f1738" filter="url(#paper-shadow)">
          <rect x={x - 2} y={300 - i * 6} width="3" height="60" />
          <rect x={x + 22} y={300 - i * 6} width="3" height="60" />
          <path d={`M${x - 6} ${300 - i * 6} h36 l-18 -22z`} />
          <rect x={x} y={300 - i * 6} width="24" height="18" />
          <rect x={x + 9} y={305 - i * 6} width="6" height="7" fill="#F5C451" opacity="0.8" className="flicker" />
        </g>
      ))}
      <path d="M0 380 Q100 360 200 375 T400 365 V700 H0Z" fill="#122a4a" filter="url(#paper-shadow)" />
      <g stroke="#3e6a99" strokeOpacity="0.35" strokeWidth="1.5">
        <path d="M30 400 h40 M120 415 h60 M250 405 h50 M330 425 h40" />
      </g>
      <path d="M0 450 Q80 430 170 448 T400 440 V700 H0Z" fill="#0d1530" filter="url(#paper-shadow)" />
      {Array.from({ length: 14 }, (_, i) => (
        <path key={i} d={`M${i * 30 + 6} 452 q3 -18 6 -26 q2 10 1 26z`} fill="#0b1226" />
      ))}
    </>
  );
}

function City() {
  return (
    <>
      <Moon x={90} y={96} r={14} />
      <path d="M0 300 h30 v-60 h20 v-20 h10 v20 h20 v80 h20 v-110 l15 -20 l15 20 v110 h25 v-50 h30 v-40 h12 v40 h18 v70 h30 v-90 h10 l10 -16 l10 16 v90 h25 v-60 h40 v60 h20 V700 H0Z" fill="#161e45" filter="url(#paper-shadow)" />
      <g fill="#0f1738" filter="url(#paper-shadow)">
        <rect x="250" y="170" width="44" height="200" />
        <path d="M244 170 h56 l-28 -40z" />
        <circle cx="272" cy="200" r="15" fill="#1b2556" />
        <path d="M272 200 v-11 M272 200 l7 4" stroke="#F5C451" strokeOpacity="0.6" strokeWidth="2" />
      </g>
      <path d="M0 380 h50 v-30 h30 v30 h40 v-50 h20 v50 h60 v-40 h30 v40 h50 v-30 h40 v30 h80 V700 H0Z" fill="#111938" filter="url(#paper-shadow)" />
      {[70, 130, 220, 330].map((x) => (
        <rect key={x} x={x} y={392} width="6" height="8" fill="#F5C451" opacity="0.7" className="flicker" />
      ))}
      <path d="M0 440 h400 V700 H0Z" fill="#0c1330" />
      <path d="M0 440 L40 430 H360 L400 440" fill="#0c1330" stroke="#202a5a" />
    </>
  );
}

function Gnomon() {
  return (
    <>
      <circle cx="200" cy="140" r="60" fill="#7B7CF0" opacity="0.08" />
      <path d="M0 360 L120 220 L170 260 L230 170 L300 250 L340 230 L400 290 V700 H0Z" fill="#161d44" filter="url(#paper-shadow)" />
      <path d="M200 120 L214 330 H186Z" fill="#0f1638" filter="url(#paper-shadow)" />
      <path d="M70 360 Q200 320 330 360 Q200 400 70 360Z" fill="#141c43" stroke="#2a3570" filter="url(#paper-shadow)" />
      <g stroke="#cfd6ff" strokeOpacity="0.25">
        {Array.from({ length: 9 }, (_, i) => {
          const a = Math.PI * (i / 8);
          return <line key={i} x1="200" y1="360" x2={200 - Math.cos(a) * 120} y2={360 - Math.sin(a) * 30} />;
        })}
      </g>
      <path d="M0 420 Q100 400 200 415 T400 405 V700 H0Z" fill="#0f1534" filter="url(#paper-shadow)" />
      <path d="M0 455 Q120 440 220 455 T400 450 V700 H0Z" fill="#0a1028" />
    </>
  );
}

export const Backdrop = memo(function Backdrop({ act }: { act: number }) {
  return (
    <svg className="backdrop" viewBox="0 0 400 500" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0a0f24" />
          <stop offset="0.6" stopColor="#0F1630" />
          <stop offset="1" stopColor="#1a2350" />
        </linearGradient>
      </defs>
      <rect width="400" height="500" fill="url(#sky)" />
      <Stars n={act === 3 ? 90 : 50} seed={act * 977} />
      {act === 1 ? <Fields /> : act === 2 ? <City /> : <Gnomon />}
    </svg>
  );
});

/** The Lamplighter: small cut-paper figure with a lantern. */
export const Lamplighter = memo(function Lamplighter({ glow }: { glow: string }) {
  return (
    <svg className="hero-art" viewBox="0 0 60 80" aria-hidden="true">
      <circle cx="44" cy="40" r="16" fill={glow} opacity="0.25" className="lantern-glow" />
      <g fill="#070b1a" stroke="#2a3466" strokeWidth="0.8" filter="url(#paper-shadow)">
        <path d="M22 10 L34 10 L38 18 L18 18Z" />
        <path d="M14 18 H42 L40 21 H16Z" />
        <circle cx="28" cy="25" r="6" />
        <path d="M18 32 C20 30 36 30 38 32 L42 72 L14 72Z" />
        <path d="M36 36 L46 30 L48 33 L39 40Z" />
        <rect x="45" y="20" width="1.2" height="12" />
        <path d="M40 32 H51 L50 34 H41Z" />
        <rect x="41" y="34" width="9" height="12" rx="1" />
        <path d="M40 46 H51 L50 49 H41Z" />
      </g>
      <path d="M45.5 37 c-2 2.5 -2 5 0 7 c2 -2 2 -4.5 0 -7z" fill={glow} className="flicker" />
    </svg>
  );
});
