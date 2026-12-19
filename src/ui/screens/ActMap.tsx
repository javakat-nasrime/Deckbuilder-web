/**
 * Act map: the whole branching act is visible from the start. The player climbs
 * floor by floor, choosing among the rooms joined to the one they are in.
 */
import { useEffect, useRef } from 'react';
import { MAP_COLS, MAP_FLOORS, type MapNode } from '../../engine/map.js';
import { ECONOMY, mapChoices, type NodeType, type RunState } from '../../engine/run.js';
import { sfx } from '../audio.js';
import { ACT_NAMES, NODE_LABEL } from '../game.js';

export const ROOM: Record<NodeType, { color: string; text: string }> = {
  fight: { color: '#e8142c', text: 'Win a card.' },
  elite: { color: '#ff2d6f', text: 'Hard fight. Better card.' },
  boss: { color: '#e8142c', text: 'The boss.' },
  shop: { color: '#ffb21e', text: 'Buy cards. Remove one.' },
  rest: { color: '#ff8a1e', text: `Heal ${Math.round(ECONOMY.restHealPct * 100)}% HP.` },
  event: { color: '#22e3c4', text: 'Something by the road.' },
  cache: { color: '#f5c451', text: `Gain ${ECONOMY.cacheGold} gold.` },
};

export function RoomGlyph({ type }: { type: NodeType }) {
  const c = ROOM[type].color;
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


const COL_W = 56;
const FLOOR_H = 66;
const PAD_X = 30;
const PAD_TOP = 70;
const PAD_BOTTOM = 40;
const W = PAD_X * 2 + COL_W * (MAP_COLS - 1);
const H = PAD_TOP + PAD_BOTTOM + FLOOR_H * MAP_FLOORS;

/** Small fixed offset per room so the grid reads as a hand-drawn chart, not a table. */
function jitter(id: number, k: number): number {
  const x = Math.sin(id * 12.9898 + k * 78.233) * 43758.5453;
  return (x - Math.floor(x) - 0.5) * 2;
}

function pos(n: MapNode): { x: number; y: number } {
  if (n.type === 'boss') return { x: W / 2, y: PAD_TOP - 26 };
  return {
    x: PAD_X + n.col * COL_W + jitter(n.id, 1) * 4,
    y: H - PAD_BOTTOM - n.floor * FLOOR_H + jitter(n.id, 2) * 5,
  };
}

export function ActMapView({ run, onMove }: { run: RunState; onMove?: (id: number) => void }) {
  const { nodes } = run.map;
  const choices = onMove && run.phase === 'path' ? mapChoices(run) : [];
  const visited = new Set<number>();
  // Walk back the route: each visited floor's room is the one on that floor that leads to the next.
  const route: number[] = [];
  if (run.mapPos >= 0) {
    route.unshift(run.mapPos);
    for (let f = (nodes[run.mapPos]?.floor ?? 0) - 1; f >= 0; f--) {
      const child = route[0]!;
      const type = run.nodes[f];
      const p = nodes.find((n) => n.floor === f && n.next.includes(child) && n.type === type);
      if (!p) break;
      route.unshift(p.id);
    }
  }
  route.forEach((id) => visited.add(id));
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const here = run.mapPos >= 0 ? nodes[run.mapPos]! : null;
    const y = here ? pos(here).y : H;
    el.scrollTop = Math.max(0, y - el.clientHeight * 0.62);
  }, [run.mapPos, nodes]);

  const edgeClass = (a: MapNode, b: MapNode) =>
    visited.has(a.id) && visited.has(b.id) ? 'walked' : a.id === run.mapPos && choices.includes(b.id) ? 'open' : '';

  return (
    <div className="actmap-scroll" ref={scroller}>
      <svg className="actmap" viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="Act map">
        {nodes.flatMap((a) =>
          a.next.map((t) => {
            const b = nodes[t]!;
            const p = pos(a);
            const q = pos(b);
            return <line key={`${a.id}-${t}`} className={`edge ${edgeClass(a, b)}`} x1={p.x} y1={p.y} x2={q.x} y2={q.y} />;
          }),
        )}
        {run.mapPos < 0 &&
          choices.map((id) => {
            const q = pos(nodes[id]!);
            return <line key={`s${id}`} className="edge open" x1={q.x} y1={H} x2={q.x} y2={q.y} />;
          })}
        {nodes.map((n) => {
          const { x, y } = pos(n);
          const can = choices.includes(n.id);
          const boss = n.type === 'boss';
          const r = boss ? 26 : 17;
          const past = n.floor <= run.nodeIndex && !visited.has(n.id) && run.mapPos >= 0;
          return (
            <g
              key={n.id}
              className={`room room-${n.type} ${can ? 'can' : ''} ${visited.has(n.id) ? 'visited' : ''} ${n.id === run.mapPos ? 'here' : ''} ${past ? 'past' : ''}`}
              transform={`translate(${x} ${y})`}
              style={{ ['--rc' as string]: ROOM[n.type].color }}
              onClick={can ? () => onMove?.(n.id) : undefined}
              role={can ? 'button' : undefined}
              aria-label={can ? `Go to ${ROOM[n.type].text}` : undefined}
            >
              {can && <circle className="hit" r={24} />}
              {can && <circle className="pulse" r={r + 4} />}
              <circle className="disc" r={r} />
              <svg x={-r * 0.78} y={-r * 0.78} width={r * 1.56} height={r * 1.56} viewBox="0 0 64 64" overflow="visible">
                <RoomGlyph type={n.type} />
              </svg>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

const LEGEND: NodeType[] = ['fight', 'elite', 'event', 'shop', 'rest', 'cache'];

export function MapLegend() {
  return (
    <div className="map-legend">
      {LEGEND.map((t) => (
        <span key={t} className="ml-item" style={{ ['--rc' as string]: ROOM[t].color }}>
          <svg viewBox="0 0 64 64" width="18" height="18" aria-hidden="true">
            <RoomGlyph type={t} />
          </svg>
          {NODE_LABEL[t]}
        </span>
      ))}
    </div>
  );
}

export function ActMapScreen({ run, onMove }: { run: RunState; onMove: (id: number) => void }) {
  return (
    <div className="screen map-screen">
      <div className="map-head">
        <span className="eyebrow">
          Act {run.act}: {ACT_NAMES[run.act - 1]}
        </span>
        <h2>Choose a room</h2>
      </div>
      <ActMapView run={run} onMove={(id) => (sfx.tap(), onMove(id))} />
      <MapLegend />
    </div>
  );
}
