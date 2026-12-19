/**
 * Enemy silhouettes: dark cut paper with glowing eyes in the color of light
 * the creature resists. Drawn by hand for this project.
 */
import { memo, type ReactNode } from 'react';

const BODY = '#16111c';

/** Eye color per enemy: the Hour it pressures (see content/enemies.ts). */
export const ENEMY_EYE: Record<string, string> = {
  mire_toad: '#7B7CF0',
  fog_wraith: '#cfe3ff',
  stilt_crow: '#F5C451',
  scarecrow: '#EE7FA8',
  rust_beetle: '#F5C451',
  moth_swarm: '#D9553B',
  clock_hound: '#3CC2B0',
  bell_ringer: '#EE7FA8',
  lamp_thief: '#3CC2B0',
  gloom_knight: '#D9553B',
  bell_toad: '#F5C451',
  stilled_choir: '#cfe3ff',
  long_night: '#F5C451',
};

const Eye = ({ x, y, r = 3, c }: { x: number; y: number; r?: number; c: string }) => (
  <g stroke="none" className="eye">
    <circle cx={x} cy={y} r={r * 2.6} fill={c} opacity="0.22" />
    <circle cx={x} cy={y} r={r} fill={c} />
    <circle cx={x - r * 0.3} cy={y - r * 0.3} r={r * 0.35} fill="#fff" />
  </g>
);

function Shape({ id, eye }: { id: string; eye: string }): ReactNode {
  switch (id) {
    case 'mire_toad':
      return (
        <>
          <path d="M14 108 C10 80 30 58 60 58 C90 58 110 80 106 108 Z" />
          <path d="M28 70 C24 56 36 48 44 58 M92 70 C96 56 84 48 76 58" />
          <ellipse cx="38" cy="58" rx="12" ry="10" />
          <ellipse cx="82" cy="58" rx="12" ry="10" />
          <path d="M8 110 C14 96 26 96 30 106 M112 110 C106 96 94 96 90 106" />
          <Eye x={38} y={57} r={4} c={eye} />
          <Eye x={82} y={57} r={4} c={eye} />
          <path d="M40 84 Q60 92 80 84" stroke={eye} strokeOpacity="0.5" strokeWidth="1.5" fill="none" />
        </>
      );
    case 'fog_wraith':
      return (
        <>
          <path d="M60 18 C36 18 28 40 30 62 C32 84 24 96 18 110 C28 104 34 112 42 104 C48 112 54 104 60 112 C66 104 72 112 78 104 C86 112 92 104 102 110 C96 96 88 84 90 62 C92 40 84 18 60 18 Z" opacity="0.92" />
          <path d="M30 60 C18 64 10 76 12 88 C20 80 26 76 32 76 M90 60 C102 64 110 76 108 88 C100 80 94 76 88 76" opacity="0.8" />
          <Eye x={50} y={46} r={3.5} c={eye} />
          <Eye x={70} y={46} r={3.5} c={eye} />
          <ellipse cx="60" cy="62" rx="5" ry="7" fill={eye} opacity="0.25" />
        </>
      );
    case 'stilt_crow':
      return (
        <>
          <path d="M58 30 C44 30 36 42 38 56 C40 68 50 74 62 72 C76 70 84 58 80 46 C77 36 70 30 58 30 Z" />
          <path d="M60 32 C62 22 70 18 78 20 C72 24 70 28 70 34Z" />
          <path d="M78 40 L104 44 L80 50Z" />
          <path d="M40 50 C26 52 16 62 12 74 C24 68 34 66 44 66Z" />
          <rect x="52" y="70" width="3" height="40" />
          <rect x="64" y="70" width="3" height="40" />
          <path d="M46 110 h14 M58 110 h14" stroke={BODY} strokeWidth="3" />
          <Eye x={70} y={42} r={3.2} c={eye} />
        </>
      );
    case 'scarecrow':
      return (
        <>
          <rect x="57" y="20" width="6" height="92" />
          <rect x="14" y="44" width="92" height="6" />
          <path d="M44 14 L76 14 L80 22 L40 22 Z" />
          <circle cx="60" cy="32" r="12" />
          <path d="M36 46 L84 46 L78 84 L42 84 Z" />
          <path d="M14 46 l-6 10 l8 -2 l2 8 l4 -12 M106 46 l6 10 l-8 -2 l-2 8 l-4 -12" />
          <path d="M42 84 l-4 10 l8 -4 l4 8 l4 -10 l6 8 l4 -10 l6 6 l2 -10" />
          <Eye x={55} y={31} r={2.6} c={eye} />
          <Eye x={66} y={32} r={2.2} c={eye} />
          <path d="M52 38 l3 2 l3 -2 l3 2 l3 -2 l3 2" stroke={eye} strokeOpacity="0.6" strokeWidth="1.2" fill="none" />
        </>
      );
    case 'rust_beetle':
      return (
        <>
          <ellipse cx="60" cy="78" rx="40" ry="28" />
          <path d="M60 50 V106" stroke="#000" strokeWidth="1.5" />
          <ellipse cx="60" cy="50" rx="16" ry="12" />
          <path d="M50 42 C44 30 38 26 30 26 M70 42 C76 30 82 26 90 26" stroke={BODY} strokeWidth="3" fill="none" />
          {[0, 1, 2].map((i) => (
            <path key={i} d={`M${26 - i * 2} ${70 + i * 12} l-14 ${6 + i * 2} M${94 + i * 2} ${70 + i * 12} l14 ${6 + i * 2}`} stroke={BODY} strokeWidth="3.5" />
          ))}
          {[0, 1, 2, 3, 4].map((i) => (
            <path key={`s${i}`} d={`M${34 + i * 13} ${58 - (i % 2) * 3} l3 -8 l3 8z`} />
          ))}
          <Eye x={53} y={48} r={2.6} c={eye} />
          <Eye x={67} y={48} r={2.6} c={eye} />
        </>
      );
    case 'moth_swarm':
      return (
        <>
          {[
            [40, 50, 1.1],
            [78, 40, 0.9],
            [62, 78, 1.2],
            [30, 88, 0.7],
            [92, 80, 0.8],
          ].map(([x, y, s], i) => (
            <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
              <path d="M0 0 C-10 -16 -26 -14 -24 -2 C-22 6 -10 6 0 0 C10 6 22 6 24 -2 C26 -14 10 -16 0 0Z" />
              <path d="M0 0 C-6 6 -16 14 -12 18 C-8 20 -2 12 0 4 C2 12 8 20 12 18 C16 14 6 6 0 0Z" />
              <ellipse cx="0" cy="2" rx="2.5" ry="9" />
              <Eye x={-2.5} y={-4} r={1.4} c={eye} />
              <Eye x={2.5} y={-4} r={1.4} c={eye} />
            </g>
          ))}
        </>
      );
    case 'clock_hound':
      return (
        <>
          <path d="M20 66 C24 54 40 50 60 52 C76 53 84 50 90 42 L98 30 L104 40 L110 44 L104 56 C100 62 94 66 90 70 L92 108 L84 108 L80 78 L46 80 L40 108 L32 108 L30 78 C22 76 18 72 20 66Z" />
          <path d="M22 66 C12 62 8 52 10 42 C14 52 18 56 24 58" />
          <circle cx="60" cy="66" r="10" fill={BODY} stroke={eye} strokeOpacity="0.5" strokeWidth="1.5" />
          <path d="M60 66 V59 M60 66 L65 69" stroke={eye} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M98 30 L94 20 L104 28Z" />
          <Eye x={102} y={42} r={2.6} c={eye} />
          <path d="M104 52 l2 4 l2 -4" stroke={eye} strokeOpacity="0.6" fill="none" />
        </>
      );
    case 'bell_ringer':
      return (
        <>
          <path d="M60 10 C52 10 48 16 48 22 L72 22 C72 16 68 10 60 10Z" />
          <circle cx="60" cy="30" r="10" />
          <path d="M40 40 C44 36 76 36 80 40 L92 108 L28 108 Z" />
          <path d="M80 46 L100 34 L104 40 L86 54 Z" />
          <path d="M96 38 C88 40 86 52 88 60 L112 60 C114 52 110 40 102 38Z" />
          <circle cx="100" cy="64" r="3.5" />
          <path d="M40 46 L22 60 L26 66 L44 56Z" />
          <Eye x={56} y={30} r={2.6} c={eye} />
          <Eye x={65} y={30} r={2.6} c={eye} />
          <path d="M88 60 h24" stroke={eye} strokeOpacity="0.5" />
        </>
      );
    case 'lamp_thief':
      return (
        <>
          <path d="M60 14 C44 14 38 28 40 42 L80 42 C82 28 76 14 60 14Z" />
          <path d="M40 40 C32 54 30 70 34 86 L28 108 L52 108 L58 86 L62 86 L68 108 L92 108 L86 86 C90 70 88 54 80 40Z" />
          <path d="M80 50 L104 70 L100 76 L76 60Z" />
          <path d="M40 52 L18 40 L14 46 L36 62Z" />
          <g transform="translate(10 30)">
            <rect x="-4" y="0" width="8" height="3" />
            <path d="M-6 3 H6 L4 6 H-4Z" />
            <rect x="-5" y="6" width="10" height="12" fill={BODY} stroke={eye} strokeOpacity="0.4" />
            <path d="M0 9 c-2 3 -2 5 0 7 c2 -2 2 -4 0 -7z" fill={eye} opacity="0.8" />
          </g>
          <path d="M102 72 l10 -14 l2 2 l-8 14z" fill="#000" />
          <Eye x={53} y={32} r={2.4} c={eye} />
          <Eye x={67} y={32} r={2.4} c={eye} />
        </>
      );
    case 'gloom_knight':
      return (
        <>
          <path d="M60 8 L66 18 L54 18 Z" />
          <path d="M46 20 C46 14 74 14 74 20 L76 42 L44 42 Z" />
          <path d="M34 44 C40 40 80 40 86 44 L92 72 L84 76 L82 108 L66 108 L60 82 L54 108 L38 108 L36 76 L28 72 Z" />
          <path d="M20 48 C12 58 12 80 24 94 L40 84 C32 74 32 60 36 50 Z" />
          <path d="M92 20 L96 20 L98 100 L94 104 L90 100 Z" />
          <path d="M84 30 H106 V34 H84 Z" />
          <path d="M48 30 H72" stroke={eye} strokeWidth="2.5" />
          <Eye x={54} y={30} r={2} c={eye} />
          <Eye x={66} y={30} r={2} c={eye} />
        </>
      );
    case 'bell_toad':
      return (
        <>
          <path d="M6 110 C2 70 26 40 60 40 C94 40 118 70 114 110 Z" />
          <ellipse cx="34" cy="42" rx="14" ry="12" />
          <ellipse cx="86" cy="42" rx="14" ry="12" />
          <path d="M44 66 C44 56 76 56 76 66 L80 96 H40 Z" fill={BODY} stroke={eye} strokeOpacity="0.45" strokeWidth="2" />
          <circle cx="60" cy="98" r="4" fill={eye} opacity="0.6" />
          <path d="M60 52 V58" stroke={eye} strokeOpacity="0.45" strokeWidth="2" />
          <path d="M18 70 Q60 84 102 70" stroke="#000" strokeWidth="2" fill="none" />
          <Eye x={34} y={41} r={5} c={eye} />
          <Eye x={86} y={41} r={5} c={eye} />
        </>
      );
    case 'stilled_choir':
      return (
        <>
          {[
            [30, 0.8],
            [60, 1],
            [90, 0.8],
          ].map(([x, s], i) => (
            <g key={i} transform={`translate(${x} ${i === 1 ? 10 : 24}) scale(${s})`}>
              <circle cx="0" cy="12" r="10" />
              <path d="M-14 24 C-10 20 10 20 14 24 L20 96 L-20 96 Z" />
              <ellipse cx="0" cy="18" rx="3.5" ry="5" fill={eye} opacity="0.55" />
              <Eye x={-3.5} y={10} r={1.8} c={eye} />
              <Eye x={3.5} y={10} r={1.8} c={eye} />
            </g>
          ))}
          <path d="M8 110 H112" stroke={BODY} strokeWidth="6" />
          <path d="M30 4 a30 30 0 0 1 60 0" stroke={eye} strokeOpacity="0.35" strokeWidth="2" fill="none" />
        </>
      );
    case 'long_night':
      return (
        <>
          <circle cx="60" cy="52" r="40" fill={eye} opacity="0.25" />
          <circle cx="60" cy="52" r="34" />
          <path d="M60 52 m-40 0 a40 40 0 0 1 80 0" stroke={eye} strokeOpacity="0.7" strokeWidth="2" fill="none" />
          {Array.from({ length: 16 }, (_, i) => (
            <path key={i} d="M60 6 l3 9 h-6z" transform={`rotate(${i * 22.5} 60 52)`} fill={eye} opacity="0.55" />
          ))}
          <path d="M34 48 C40 42 52 44 54 50 C48 52 40 52 34 48Z M86 48 C80 42 68 44 66 50 C72 52 80 52 86 48Z" fill={eye} />
          <path d="M44 70 Q60 80 76 70" stroke={eye} strokeWidth="2" fill="none" />
          <path d="M20 112 C26 92 40 84 60 84 C80 84 94 92 100 112 Z" />
        </>
      );
    default:
      return (
        <>
          <ellipse cx="60" cy="76" rx="34" ry="32" />
          <Eye x={50} y={66} c={eye} />
          <Eye x={70} y={66} c={eye} />
        </>
      );
  }
}

export const EnemyArt = memo(function EnemyArt({ id }: { id: string }) {
  const eye = ENEMY_EYE[id] ?? '#F5C451';
  return (
    <svg className="enemy-art" viewBox="0 0 120 120" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <ellipse cx="60" cy="112" rx="44" ry="6" fill="#000" opacity="0.35" />
      {/* Comic noir: lantern rim from the lower left, the enemy's own Hour light from behind. */}
      <g className="rim-layer" style={{ ['--rim' as string]: '#ffb21e' }} transform="translate(-2.2 1.6)">
        <Shape id={id} eye={eye} />
      </g>
      <g className="rim-layer" style={{ ['--rim' as string]: eye }} transform="translate(2.4 -2)">
        <Shape id={id} eye={eye} />
      </g>
      <g fill={BODY} stroke="#000" strokeWidth="2.4" strokeLinejoin="round">
        <Shape id={id} eye={eye} />
      </g>
    </svg>
  );
});
