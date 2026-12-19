/**
 * Path choice: two or three doors before each middle node of an act.
 * Each door shows what lies behind it; tapping one goes there.
 */
import { ECONOMY, type NodeType, type RunState } from '../../engine/run.js';
import { sfx } from '../audio.js';
import { Backdrop } from '../components/Backdrop.js';
import { ACT_NAMES, NODE_LABEL } from '../game.js';

const DOOR: Record<NodeType, { color: string; text: string }> = {
  fight: { color: '#e8142c', text: 'Win a card.' },
  elite: { color: '#ff2d6f', text: 'Hard fight. Better card.' },
  boss: { color: '#e8142c', text: 'The boss.' },
  shop: { color: '#ffb21e', text: 'Buy cards. Remove one.' },
  rest: { color: '#ff8a1e', text: `Heal ${Math.round(ECONOMY.restHealPct * 100)}% HP.` },
  event: { color: '#22e3c4', text: 'Something by the road.' },
  cache: { color: '#f5c451', text: `Gain ${ECONOMY.cacheGold} gold.` },
};

function DoorGlyph({ type }: { type: NodeType }) {
  const c = DOOR[type].color;
  const ink = { stroke: '#000', strokeWidth: 3, strokeLinejoin: 'round' as const };
  switch (type) {
    case 'fight':
      return (
        <g {...ink} fill={c} transform="rotate(40 32 32)">
          <path d="M28 40 V12 L32 5 L36 12 V40Z" />
          <rect x="18" y="40" width="28" height="6" />
          <rect x="29" y="46" width="6" height="9" />
          <circle cx="32" cy="58" r="3.5" />
        </g>
      );
    case 'elite':
    case 'boss':
      return (
        <g {...ink} fill={c}>
          <path d="M12 22 L22 34 L32 14 L42 34 L52 22 L48 50 H16Z" />
          <circle cx="25" cy="42" r="3" fill="#000" stroke="none" />
          <circle cx="39" cy="42" r="3" fill="#000" stroke="none" />
        </g>
      );
    case 'shop':
      return (
        <g {...ink} fill={c}>
          <path d="M16 26 H48 L44 54 H20Z" />
          <path d="M24 26 C24 14 40 14 40 26" fill="none" stroke={c} strokeWidth={4} />
        </g>
      );
    case 'rest':
      return (
        <g {...ink} fill={c}>
          <path d="M32 10 C22 26 16 34 20 46 C24 56 40 56 44 46 C48 34 42 26 32 10Z" />
          <path d="M32 30 C28 38 28 42 30 48 C32 51 34 50 35 47 C36 42 35 37 32 30Z" fill="#fff4d6" stroke="none" />
        </g>
      );
    case 'event':
      return (
        <g {...ink} fill={c}>
          <path d="M30 56 V16" stroke={c} strokeWidth={5} />
          <path d="M14 18 H44 L50 24 L44 30 H14Z" />
          <path d="M50 34 H22 L16 40 L22 46 H50Z" />
        </g>
      );
    case 'cache':
      return (
        <g {...ink} fill={c}>
          <ellipse cx="32" cy="44" rx="16" ry="6" />
          <path d="M16 44 V36 M48 44 V36" />
          <ellipse cx="32" cy="36" rx="16" ry="6" />
          <ellipse cx="32" cy="28" rx="13" ry="5" />
        </g>
      );
  }
}

export function Doors({ run, onPick }: { run: RunState; onPick: (index: number) => void }) {
  const doors = run.doors ?? [];
  return (
    <div className="screen doors-screen">
      <Backdrop act={run.act} />
      <div className="doors-content">
        <p className="eyebrow">{ACT_NAMES[run.act - 1]}</p>
        <h2>Choose a door</h2>
        <div className={`doors n${doors.length}`}>
          {doors.map((pos, i) => {
            const t = run.nodes[pos] as NodeType;
            return (
              <button
                key={pos}
                className={`door door-${t}`}
                style={{ ['--dc' as string]: DOOR[t].color, ['--i' as string]: i }}
                onClick={() => {
                  sfx.tap();
                  onPick(i);
                }}
              >
                <span className="door-frame">
                  <span className="door-arch">
                    <svg viewBox="0 0 64 64" aria-hidden="true">
                      <DoorGlyph type={t} />
                    </svg>
                  </span>
                </span>
                <span className="door-name">{NODE_LABEL[t]}</span>
                <span className="door-text">{DOOR[t].text}</span>
              </button>
            );
          })}
        </div>
        <p className="hint">
          Step {run.nodeIndex + 1} of {run.nodes.length}
        </p>
      </div>
    </div>
  );
}
