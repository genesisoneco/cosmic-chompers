import { wrapX } from './maze';

/** Directions: 0 = up, 1 = right, 2 = down, 3 = left, -1 = none. */
export const DX = [0, 1, 0, -1];
export const DY = [-1, 0, 1, 0];
export const NONE = -1;

export const opposite = (d: number) => (d < 0 ? d : (d + 2) % 4);

/**
 * Something that moves tile to tile. (tx, ty) is the last tile centre it passed,
 * dir the way it is heading, t the progress (0..1) toward the next centre.
 */
export interface Mover {
  tx: number;
  ty: number;
  dir: number;
  t: number;
  /** Last direction actually travelled; used for facing when stopped. */
  facing: number;
}

export function makeMover(x: number, y: number, facing = 3): Mover {
  return { tx: x, ty: y, dir: NONE, t: 0, facing };
}

export function moverPos(m: Mover): { x: number; y: number } {
  if (m.dir < 0) return { x: m.tx, y: m.ty };
  return { x: m.tx + DX[m.dir] * m.t, y: m.ty + DY[m.dir] * m.t };
}

/** Turns around mid-tile. */
export function reverse(m: Mover, w: number): void {
  if (m.dir < 0) return;
  if (m.t > 0) {
    m.tx = wrapX(m.tx + DX[m.dir], w);
    m.ty += DY[m.dir];
    m.t = 1 - m.t;
  }
  m.dir = opposite(m.dir);
  m.facing = m.dir;
}

/**
 * Advances a mover by `dist` tiles. At each tile centre `decide` picks the next direction;
 * `canEnter` says whether a tile may be entered. `onArrive` fires at each new centre.
 */
export function advance(
  m: Mover,
  dist: number,
  w: number,
  canEnter: (x: number, y: number) => boolean,
  decide: (m: Mover) => number,
  onArrive?: (m: Mover) => void,
): void {
  let guard = 0;
  while (dist > 1e-9 && guard++ < 32) {
    if (m.t === 0) {
      const d = decide(m);
      if (d < 0 || !canEnter(m.tx + DX[d], m.ty + DY[d])) {
        m.dir = NONE;
        return;
      }
      m.dir = d;
      m.facing = d;
    }
    const step = Math.min(dist, 1 - m.t);
    m.t += step;
    dist -= step;
    if (m.t >= 1 - 1e-9) {
      m.tx = wrapX(m.tx + DX[m.dir], w);
      m.ty += DY[m.dir];
      m.t = 0;
      onArrive?.(m);
    }
  }
}
