import { mulberry32, shuffle, type Rng } from '../lib/rng';

export const MAZE_W = 21;
export const MAZE_H = 23;

export const WALL = 0;
export const PATH = 1;
export const SPAWN = 2;
export const GATE = 3;

export const DUST = 1;
export const CORE = 2;

export interface Point {
  x: number;
  y: number;
}

export interface Maze {
  w: number;
  h: number;
  tiles: Uint8Array;
  /** 0 = nothing, DUST or CORE. */
  items: Uint8Array;
  itemCount: number;
  playerStart: Point;
  /** Tile just outside the gate where enemies enter play. */
  gateExit: Point;
  gate: Point;
  /** Center of the enemy nebula (spawn room). */
  home: Point;
  /** Where enemies wait before release. */
  homeSpots: Point[];
  tunnelRow: number;
  /** Corner targets used when enemies scatter. */
  corners: Point[];
}

// Spawn box (with its walls) occupies x 6..14, y 8..14; the ring path around it runs on x=5/15, y=7/15.
const BOX = { x0: 6, x1: 14, y0: 8, y1: 14 };
const CENTER_X = (MAZE_W - 1) / 2; // 10
const TUNNEL_ROW = 11;
const PLAYER_START: Point = { x: CENTER_X, y: 17 };

const inBox = (x: number, y: number) => x >= BOX.x0 && x <= BOX.x1 && y >= BOX.y0 && y <= BOX.y1;

/** Lattice cell in the left half (including the column next to the centre). */
const isLeftCell = (x: number, y: number) =>
  x % 2 === 1 && y % 2 === 1 && x >= 1 && x <= CENTER_X - 1 && y >= 1 && y <= MAZE_H - 2 && !inBox(x, y);

export function wrapX(x: number, w = MAZE_W): number {
  return ((x % w) + w) % w;
}

export function tileAt(m: Maze, x: number, y: number): number {
  if (y < 0 || y >= m.h) return WALL;
  return m.tiles[y * m.w + wrapX(x, m.w)];
}

export function generateMaze(seed: number): Maze {
  const rng = mulberry32(seed);
  const w = MAZE_W;
  const h = MAZE_H;
  const tiles = new Uint8Array(w * h); // all WALL

  const get = (x: number, y: number) => (y < 0 || y >= h ? WALL : tiles[y * w + wrapX(x)]);
  const set = (x: number, y: number, v: number) => {
    tiles[y * w + x] = v;
    tiles[y * w + (w - 1 - x)] = v;
  };

  carveLeftHalf(rng, set);

  // Ring around the spawn box (lattice-aligned, so it joins the maze cleanly).
  for (const [x, y] of [
    [5, 8], [5, 10], [5, 12], [5, 14],
    [6, 7], [8, 7], [CENTER_X, 7],
    [6, 15], [8, 15], [CENTER_X, 15],
  ]) set(x, y, PATH);

  // Crossings through the centre column join the two halves.
  set(PLAYER_START.x, PLAYER_START.y, PATH);
  const extraCrossRows = shuffle([1, 3, 5, 19, 21], rng).slice(0, 2);
  for (const y of extraCrossRows) set(CENTER_X, y, PATH);

  // Side tunnel that wraps around the screen.
  set(0, TUNNEL_ROW, PATH);

  braid(rng, get, set);
  addLoops(rng, get, set, 0.12);
  repairLonePosts(get, set);

  // Spawn room and gate.
  for (let y = BOX.y0 + 1; y < BOX.y1; y++) {
    for (let x = BOX.x0 + 1; x < BOX.x1; x++) tiles[y * w + x] = SPAWN;
  }
  tiles[BOX.y0 * w + CENTER_X] = GATE;

  const corners: Point[] = [
    { x: 1, y: 3 },
    { x: w - 2, y: 3 },
    { x: 1, y: h - 4 },
    { x: w - 2, y: h - 4 },
  ];

  const items = new Uint8Array(w * h);
  let itemCount = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (tiles[y * w + x] !== PATH) continue;
      if (x === PLAYER_START.x && y === PLAYER_START.y) continue;
      if (y === TUNNEL_ROW && (x === 0 || x === w - 1)) continue;
      items[y * w + x] = DUST;
      itemCount++;
    }
  }
  for (const c of corners) items[c.y * w + c.x] = CORE;

  return {
    w,
    h,
    tiles,
    items,
    itemCount,
    playerStart: { ...PLAYER_START },
    gateExit: { x: CENTER_X, y: BOX.y0 - 1 },
    gate: { x: CENTER_X, y: BOX.y0 },
    home: { x: CENTER_X, y: TUNNEL_ROW },
    homeSpots: [
      { x: CENTER_X, y: BOX.y0 - 1 },
      { x: CENTER_X, y: TUNNEL_ROW },
      { x: CENTER_X - 2, y: TUNNEL_ROW },
      { x: CENTER_X + 2, y: TUNNEL_ROW },
    ],
    tunnelRow: TUNNEL_ROW,
    corners: [
      { x: w + 1, y: -2 },
      { x: -2, y: -2 },
      { x: w + 1, y: h + 1 },
      { x: -2, y: h + 1 },
    ],
  };
}

/** Recursive-backtracker maze over the left-half lattice, mirrored as it carves. */
function carveLeftHalf(rng: Rng, set: (x: number, y: number, v: number) => void) {
  const visited = new Set<number>();
  const key = (x: number, y: number) => y * MAZE_W + x;
  const start = { x: 1, y: 1 };
  const stack = [start];
  visited.add(key(start.x, start.y));
  set(start.x, start.y, PATH);

  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = shuffle(
      [
        [2, 0],
        [-2, 0],
        [0, 2],
        [0, -2],
      ],
      rng,
    ).filter(([dx, dy]) => isLeftCell(cur.x + dx, cur.y + dy) && !visited.has(key(cur.x + dx, cur.y + dy)));
    if (!options.length) {
      stack.pop();
      continue;
    }
    const [dx, dy] = options[0];
    const nx = cur.x + dx;
    const ny = cur.y + dy;
    set(cur.x + dx / 2, cur.y + dy / 2, PATH);
    set(nx, ny, PATH);
    visited.add(key(nx, ny));
    stack.push({ x: nx, y: ny });
  }
}

type Getter = (x: number, y: number) => number;
type Setter = (x: number, y: number, v: number) => void;

/** Walls a left-half cell could open: [wallX, wallY]. Includes crossings through the centre column. */
function openableWalls(x: number, y: number, get: Getter): [number, number][] {
  const out: [number, number][] = [];
  for (const [dx, dy] of [
    [2, 0],
    [-2, 0],
    [0, 2],
    [0, -2],
  ]) {
    const wx = x + dx / 2;
    const wy = y + dy / 2;
    if (get(wx, wy) !== WALL) continue;
    const nx = x + dx;
    const ny = y + dy;
    const crossesCentre = nx === CENTER_X + 1 && !inBox(CENTER_X, ny);
    if (isLeftCell(nx, ny) || crossesCentre) out.push([wx, wy]);
  }
  return out;
}

function degree(x: number, y: number, get: Getter): number {
  let n = 0;
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    if (get(x + dx, y + dy) === PATH) n++;
  }
  return n;
}

/**
 * True if opening wall (wx, wy) — and its mirror — would leave a wall post standing alone.
 * Lone posts look like collectibles and make the maze read badly.
 */
function wouldIsolatePost(wx: number, wy: number, get: Getter): boolean {
  const mx = MAZE_W - 1 - wx;
  const opening = (x: number, y: number) => y === wy && (x === wx || x === mx);
  const posts: [number, number][] =
    wx % 2 === 0
      ? [
          [wx, wy - 1],
          [wx, wy + 1],
        ]
      : [
          [wx - 1, wy],
          [wx + 1, wy],
        ];
  return posts.some(([px, py]) => {
    if (get(px, py) !== WALL) return false;
    let walls = 0;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = px + dx;
      const ny = py + dy;
      if (nx < 0 || nx >= MAZE_W || ny < 0 || ny >= MAZE_H) {
        walls++;
        continue;
      }
      if (!opening(nx, ny) && get(nx, ny) === WALL) walls++;
    }
    return walls === 0;
  });
}

/** Removes every dead end by opening an extra wall, so the maze is all loops. */
function braid(rng: Rng, get: Getter, set: Setter) {
  const cells: [number, number][] = [];
  for (let y = 1; y < MAZE_H - 1; y += 2) {
    for (let x = 1; x < CENTER_X; x += 2) if (isLeftCell(x, y)) cells.push([x, y]);
  }
  shuffle(cells, rng);
  for (const [x, y] of cells) {
    if (degree(x, y, get) >= 2) continue;
    const all = openableWalls(x, y, get);
    if (!all.length) continue;
    const tidy = all.filter(([wx, wy]) => !wouldIsolatePost(wx, wy, get));
    const walls = tidy.length ? tidy : all;
    // Prefer joining another dead end so one opening fixes two.
    const preferred = walls.filter(([wx, wy]) => {
      const nx = x + (wx - x) * 2;
      const ny = y + (wy - y) * 2;
      return degree(nx, ny, get) < 2;
    });
    const pool = preferred.length ? preferred : walls;
    const [wx, wy] = pool[Math.floor(rng() * pool.length)];
    set(wx, wy, PATH);
  }
}

/** Knocks out a few extra walls for more route choices. */
function addLoops(rng: Rng, get: Getter, set: Setter, chance: number) {
  for (let y = 1; y < MAZE_H - 1; y += 2) {
    for (let x = 1; x < CENTER_X; x += 2) {
      if (!isLeftCell(x, y)) continue;
      for (const [wx, wy] of openableWalls(x, y, get)) {
        if ((wx > x || wy > y) && rng() < chance && !wouldIsolatePost(wx, wy, get)) set(wx, wy, PATH);
      }
    }
  }
}

/** Every PATH tile reachable from the player start, and none a dead end? */
function isHealthy(get: Getter): boolean {
  let total = 0;
  for (let y = 0; y < MAZE_H; y++) {
    for (let x = 0; x < MAZE_W; x++) {
      if (get(x, y) !== PATH) continue;
      total++;
      if (degree(x, y, get) < 2) return false;
    }
  }
  const seen = new Set<number>([PLAYER_START.y * MAZE_W + PLAYER_START.x]);
  const queue: [number, number][] = [[PLAYER_START.x, PLAYER_START.y]];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = wrapX(x + dx);
      const ny = y + dy;
      if (get(nx, ny) !== PATH) continue;
      const k = ny * MAZE_W + nx;
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push([nx, ny]);
    }
  }
  return seen.size === total;
}

/** Closes one passage next to any lone wall post, when that keeps the maze healthy. */
function repairLonePosts(get: Getter, set: Setter) {
  const protectedTiles = new Set([
    PLAYER_START.y * MAZE_W + PLAYER_START.x,
    (BOX.y0 - 1) * MAZE_W + CENTER_X,
    TUNNEL_ROW * MAZE_W,
  ]);
  for (let py = 2; py < MAZE_H - 2; py += 2) {
    for (let px = 2; px <= CENTER_X; px += 2) {
      if (get(px, py) !== WALL) continue;
      const around: [number, number][] = [
        [px - 1, py],
        [px + 1, py],
        [px, py - 1],
        [px, py + 1],
      ];
      if (around.some(([x, y]) => get(x, y) === WALL)) continue;
      for (const [x, y] of around) {
        if (protectedTiles.has(y * MAZE_W + x) || x > CENTER_X) continue;
        set(x, y, WALL);
        if (isHealthy(get)) break;
        set(x, y, PATH);
      }
    }
  }
}
