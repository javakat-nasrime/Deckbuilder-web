/**
 * Act map: a branching grid of rooms climbed floor by floor to the boss.
 *
 * Layout follows the shape players know from roguelike deckbuilders:
 *  - A grid of MAP_COLS columns. Six walks start on the bottom floor and climb one
 *    floor at a time to an adjacent column. Walks never cross each other.
 *  - Rooms no walk touches are dropped. Every room left has at least one way up.
 *  - Fixed rows: the first floor is all fights, the middle floor is all caches,
 *    the last floor before the boss is all Hearths. The boss joins every top room.
 *  - Other rooms are rolled by weight, then rerolled until: no Dread or Hearth
 *    below DREAD_FLOOR, no Hearth on the floor before the Hearth row, no Dread,
 *    Peddler or Hearth straight after another of the same kind, and a room's
 *    exits lead to rooms of different kinds where possible.
 *  - Floors DREAD_FLOOR to MAP_FLOORS-2 (cache row aside) then get at least MIN_SHOPS
 *    Peddler and MIN_ELITES Dreads, turning random fights or events into them.
 */
import { type HasRng, int, shuffle, weighted } from './rng.js';
import type { NodeType } from './run.js';

export const MAP_COLS = 7;
/** Floors with rooms; the boss sits above them. Total act length = MAP_FLOORS + 1. */
export const MAP_FLOORS = 14;
const WALKS = 6;
const CACHE_FLOOR = 7;
const DREAD_FLOOR = 4;
const MIN_SHOPS = 1;
const MIN_ELITES = 2;

const WEIGHTS: [NodeType, number][] = [
  ['fight', 48],
  ['event', 22],
  ['elite', 12],
  ['rest', 12],
  ['shop', 6],
];

export interface MapNode {
  id: number;
  floor: number;
  col: number;
  type: NodeType;
  /** Ids of rooms on the next floor this room leads to. */
  next: number[];
}

export interface ActMap {
  nodes: MapNode[];
  /** Id of the boss room (floor MAP_FLOORS). */
  boss: number;
}

export function generateMap(rng: HasRng): ActMap {
  // edges[f][c] = set of columns on floor f+1 reached from (f, c)
  const edges: Set<number>[][] = Array.from({ length: MAP_FLOORS - 1 }, () => Array.from({ length: MAP_COLS }, () => new Set<number>()));
  const used: boolean[][] = Array.from({ length: MAP_FLOORS }, () => Array<boolean>(MAP_COLS).fill(false));

  let firstStart = -1;
  for (let w = 0; w < WALKS; w++) {
    let c = int(rng, 0, MAP_COLS - 1);
    if (w === 1) while (c === firstStart) c = int(rng, 0, MAP_COLS - 1);
    if (w === 0) firstStart = c;
    used[0]![c] = true;
    for (let f = 0; f < MAP_FLOORS - 1; f++) {
      const opts = [c - 1, c, c + 1].filter((x) => x >= 0 && x < MAP_COLS);
      shuffle(rng, opts);
      // Skip moves that would cross an existing edge between this floor and the next.
      const ok = opts.find((x) => !crosses(edges[f]!, c, x)) ?? c;
      edges[f]![c]!.add(ok);
      used[f + 1]![ok] = true;
      c = ok;
    }
  }

  const nodes: MapNode[] = [];
  const idAt: number[][] = Array.from({ length: MAP_FLOORS }, () => Array<number>(MAP_COLS).fill(-1));
  for (let f = 0; f < MAP_FLOORS; f++)
    for (let c = 0; c < MAP_COLS; c++)
      if (used[f]![c]) {
        idAt[f]![c] = nodes.length;
        nodes.push({ id: nodes.length, floor: f, col: c, type: 'fight', next: [] });
      }
  const boss: MapNode = { id: nodes.length, floor: MAP_FLOORS, col: (MAP_COLS - 1) / 2, type: 'boss', next: [] };
  for (const n of nodes) {
    if (n.floor === MAP_FLOORS - 1) n.next = [boss.id];
    else n.next = [...edges[n.floor]![n.col]!].sort((a, b) => a - b).map((x) => idAt[n.floor + 1]![x]!);
  }
  nodes.push(boss);

  const parents = new Map<number, MapNode[]>();
  for (const n of nodes) for (const t of n.next) parents.set(t, [...(parents.get(t) ?? []), n]);

  for (const n of nodes) {
    if (n.type === 'boss') continue;
    if (n.floor === 0) n.type = 'fight';
    else if (n.floor === CACHE_FLOOR) n.type = 'cache';
    else if (n.floor === MAP_FLOORS - 1) n.type = 'rest';
    else n.type = rollRoom(rng, n, parents.get(n.id) ?? [], nodes);
  }
  guarantee(rng, nodes, parents, 'shop', MIN_SHOPS);
  guarantee(rng, nodes, parents, 'elite', MIN_ELITES);
  return { nodes, boss: boss.id };
}

/** Turn random fights or events into `type` until the map has at least `min` of it, keeping the no-repeat rule. */
function guarantee(rng: HasRng, nodes: MapNode[], parents: Map<number, MapNode[]>, type: NodeType, min: number) {
  const inBand = (n: MapNode) => n.floor >= DREAD_FLOOR && n.floor <= MAP_FLOORS - 2 && n.floor !== CACHE_FLOOR;
  let have = nodes.filter((n) => n.type === type && inBand(n)).length;
  while (have < min) {
    const ok = nodes.filter(
      (n) =>
        (n.type === 'fight' || n.type === 'event') &&
        inBand(n) &&
        !(parents.get(n.id) ?? []).some((p) => p.type === type) &&
        !n.next.some((t) => nodes[t]!.type === type),
    );
    if (ok.length === 0) return;
    // Prefer rooms whose siblings are not already this type.
    const varied = ok.filter((n) => !(parents.get(n.id) ?? []).some((p) => p.next.some((t) => t !== n.id && nodes[t]!.type === type)));
    const pool = varied.length ? varied : ok;
    pool[int(rng, 0, pool.length - 1)]!.type = type;
    have++;
  }
}

function crosses(edges: Set<number>[], from: number, to: number): boolean {
  // A diagonal from->to crosses an existing diagonal to->from between the same pair of columns.
  if (from === to) return false;
  return edges[to]?.has(from) ?? false;
}

const NO_REPEAT: NodeType[] = ['elite', 'shop', 'rest'];

function rollRoom(rng: HasRng, n: MapNode, parents: MapNode[], all: MapNode[]): NodeType {
  for (let tries = 0; tries < 30; tries++) {
    const t = weighted(rng, WEIGHTS.map(([type]) => type), WEIGHTS.map(([, w]) => w));
    if ((t === 'elite' || t === 'rest') && n.floor < DREAD_FLOOR) continue;
    if (t === 'rest' && n.floor === MAP_FLOORS - 2) continue;
    if (NO_REPEAT.includes(t) && parents.some((p) => p.type === t)) continue;
    // Siblings: rooms that share a parent should differ.
    const siblings = parents.flatMap((p) => p.next).filter((id) => id !== n.id && id < n.id);
    if (siblings.some((id) => all[id]!.type === t) && tries < 20) continue;
    return t;
  }
  return 'fight';
}
