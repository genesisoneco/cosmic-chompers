import { PATH, WALL, tileAt, wrapX, type Maze, type Point } from './maze';
import { DX, DY, NONE, makeMover, opposite, type Mover } from './mover';
import type { Rng } from '../lib/rng';

export type EnemyKind = 'comet' | 'blackhole' | 'asteroid' | 'ufo';
export type EnemyMode = 'waiting' | 'leaving' | 'active' | 'returning';

export const ENEMY_KINDS: EnemyKind[] = ['comet', 'blackhole', 'asteroid', 'ufo'];

export const ENEMY_INFO: Record<EnemyKind, { name: string; how: string }> = {
  comet: { name: 'Comet', how: 'Streaks straight toward you.' },
  blackhole: { name: 'Black Hole', how: 'Sneaks ahead to cut you off.' },
  asteroid: { name: 'Asteroid', how: 'Tumbles around at random — but sometimes lunges.' },
  ufo: { name: 'UFO', how: 'Patrols the maze and chases when you get close.' },
};

/** Seconds after the round starts that each enemy leaves the nebula. */
const RELEASE_AT: Record<EnemyKind, number> = { comet: 0, blackhole: 1.5, asteroid: 5, ufo: 9 };

export interface Enemy {
  kind: EnemyKind;
  m: Mover;
  mode: EnemyMode;
  releaseAt: number;
  vulnerable: boolean;
  homeSpot: Point;
  scatterCorner: Point;
  patrolIdx: number;
  /** Random phase for animation. */
  seed: number;
}

export function createEnemies(maze: Maze): Enemy[] {
  return ENEMY_KINDS.map((kind, i) => {
    const spot = maze.homeSpots[i];
    const e: Enemy = {
      kind,
      m: makeMover(spot.x, spot.y, kind === 'comet' ? 3 : 0),
      mode: kind === 'comet' ? 'active' : 'waiting',
      releaseAt: RELEASE_AT[kind],
      vulnerable: false,
      homeSpot: spot,
      scatterCorner: maze.corners[i],
      patrolIdx: i,
      seed: i * 1.37,
    };
    return e;
  });
}

export function resetEnemy(e: Enemy): void {
  e.m = makeMover(e.homeSpot.x, e.homeSpot.y, e.kind === 'comet' ? 3 : 0);
  e.mode = e.kind === 'comet' ? 'active' : 'waiting';
  e.vulnerable = false;
}

/** Breadth-first distance from `target` to every tile enemies can walk on (-1 = unreachable). */
export function distanceField(maze: Maze, target: Point): Int16Array {
  const field = new Int16Array(maze.w * maze.h).fill(-1);
  const queue: Point[] = [target];
  field[target.y * maze.w + target.x] = 0;
  for (let qi = 0; qi < queue.length; qi++) {
    const p = queue[qi];
    const d = field[p.y * maze.w + p.x];
    for (let dir = 0; dir < 4; dir++) {
      const nx = wrapX(p.x + DX[dir], maze.w);
      const ny = p.y + DY[dir];
      if (tileAt(maze, nx, ny) === WALL) continue;
      const k = ny * maze.w + nx;
      if (field[k] !== -1) continue;
      field[k] = d + 1;
      queue.push({ x: nx, y: ny });
    }
  }
  return field;
}

export function enemyCanEnter(maze: Maze, e: Enemy, x: number, y: number): boolean {
  const t = tileAt(maze, x, y);
  if (t === PATH) return true;
  if (t === WALL) return false;
  // Spawn room and gate: only on the way in or out.
  return e.mode !== 'active';
}

export interface AIContext {
  maze: Maze;
  player: { x: number; y: number; facing: number };
  phase: 'scatter' | 'chase';
  /** Player is hidden (cloak): enemies wander. */
  playerHidden: boolean;
  rng: Rng;
  toExit: Int16Array;
  toHome: Int16Array;
}

const PATROL: Point[] = [
  { x: 3, y: 3 },
  { x: 17, y: 3 },
  { x: 17, y: 19 },
  { x: 3, y: 19 },
];

/** Tie-break order: up, left, down, right. */
const PREFERENCE = [0, 3, 2, 1];

export function decideEnemy(e: Enemy, ctx: AIContext): number {
  const { maze } = ctx;
  const m = e.m;
  const open = PREFERENCE.filter((d) => enemyCanEnter(maze, e, m.tx + DX[d], m.ty + DY[d]));
  if (!open.length) return NONE;

  if (e.mode === 'leaving' || e.mode === 'returning') {
    const field = e.mode === 'leaving' ? ctx.toExit : ctx.toHome;
    let best = open[0];
    let bestD = Infinity;
    for (const d of open) {
      const k = (m.ty + DY[d]) * maze.w + wrapX(m.tx + DX[d], maze.w);
      const v = field[k];
      if (v >= 0 && v < bestD) {
        bestD = v;
        best = d;
      }
    }
    return best;
  }

  let choices = open.filter((d) => d !== opposite(m.dir));
  if (!choices.length) choices = open;
  if (choices.length === 1) return choices[0];

  if (e.vulnerable || ctx.playerHidden) return choices[Math.floor(ctx.rng() * choices.length)];

  const target = pickTarget(e, ctx);
  if (!target) return choices[Math.floor(ctx.rng() * choices.length)];

  let best = choices[0];
  let bestD = Infinity;
  for (const d of choices) {
    const nx = m.tx + DX[d];
    const ny = m.ty + DY[d];
    const dd = (nx - target.x) ** 2 + (ny - target.y) ** 2;
    if (dd < bestD) {
      bestD = dd;
      best = d;
    }
  }
  return best;
}

function pickTarget(e: Enemy, ctx: AIContext): Point | null {
  const p = ctx.player;
  if (ctx.phase === 'scatter') return e.scatterCorner;
  switch (e.kind) {
    case 'comet':
      return { x: p.x, y: p.y };
    case 'blackhole': {
      const f = p.facing < 0 ? 0 : p.facing;
      return { x: p.x + DX[f] * 4, y: p.y + DY[f] * 4 };
    }
    case 'asteroid':
      return ctx.rng() < 0.35 ? { x: p.x, y: p.y } : null;
    case 'ufo': {
      const dist2 = (e.m.tx - p.x) ** 2 + (e.m.ty - p.y) ** 2;
      if (dist2 < 64) return { x: p.x, y: p.y };
      const goal = PATROL[e.patrolIdx % PATROL.length];
      if ((e.m.tx - goal.x) ** 2 + (e.m.ty - goal.y) ** 2 < 9) e.patrolIdx++;
      return PATROL[e.patrolIdx % PATROL.length];
    }
  }
}
