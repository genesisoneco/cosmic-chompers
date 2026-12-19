import { describe, expect, it } from 'vitest';
import { BODIES } from '../src/data/bodies';
import { CORE, DUST, GATE, PATH, SPAWN, WALL, generateMaze, tileAt, wrapX, type Maze } from '../src/game/maze';
import { hashString } from '../src/lib/rng';

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function flood(m: Maze, from: { x: number; y: number }, passable: (t: number) => boolean): Set<number> {
  const seen = new Set<number>([from.y * m.w + from.x]);
  const queue = [from];
  while (queue.length) {
    const p = queue.shift()!;
    for (const [dx, dy] of DIRS) {
      const nx = wrapX(p.x + dx, m.w);
      const ny = p.y + dy;
      if (!passable(tileAt(m, nx, ny))) continue;
      const k = ny * m.w + nx;
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push({ x: nx, y: ny });
    }
  }
  return seen;
}

const seeds: number[] = [];
for (const b of BODIES) for (let level = 1; level <= 6; level++) seeds.push(hashString(`${b.id}:${level}`));

describe('generateMaze', () => {
  it('is deterministic for a seed', () => {
    expect(generateMaze(1234).tiles).toEqual(generateMaze(1234).tiles);
  });

  it('makes different mazes for different seeds', () => {
    expect(generateMaze(1).tiles).not.toEqual(generateMaze(2).tiles);
  });

  for (const seed of seeds) {
    describe(`seed ${seed}`, () => {
      const m = generateMaze(seed);

      it('is mirror-symmetric', () => {
        for (let y = 0; y < m.h; y++) {
          for (let x = 0; x < m.w; x++) expect(tileAt(m, x, y)).toBe(tileAt(m, m.w - 1 - x, y));
        }
      });

      it('starts the player on an open tile', () => {
        expect(tileAt(m, m.playerStart.x, m.playerStart.y)).toBe(PATH);
      });

      it('lets the player reach every stardust and core', () => {
        const reach = flood(m, m.playerStart, (t) => t === PATH);
        let dust = 0;
        let cores = 0;
        for (let i = 0; i < m.items.length; i++) {
          if (m.items[i] === DUST) dust++;
          if (m.items[i] === CORE) cores++;
          if (m.items[i]) expect(reach.has(i)).toBe(true);
        }
        expect(cores).toBe(4);
        expect(dust).toBeGreaterThan(150);
        expect(dust + cores).toBe(m.itemCount);
      });

      it('has no dead ends', () => {
        for (let y = 0; y < m.h; y++) {
          for (let x = 0; x < m.w; x++) {
            if (tileAt(m, x, y) !== PATH) continue;
            const open = DIRS.filter(([dx, dy]) => tileAt(m, x + dx, y + dy) === PATH).length;
            expect(open, `dead end at ${x},${y}`).toBeGreaterThanOrEqual(2);
          }
        }
      });

      it('keeps lone wall posts rare', () => {
        let lone = 0;
        for (let y = 1; y < m.h - 1; y++) {
          for (let x = 1; x < m.w - 1; x++) {
            if (tileAt(m, x, y) !== WALL) continue;
            if (!DIRS.some(([dx, dy]) => tileAt(m, x + dx, y + dy) === WALL)) lone++;
          }
        }
        expect(lone).toBeLessThanOrEqual(4);
      });

      it('connects the spawn room to the maze through the gate', () => {
        expect(tileAt(m, m.gate.x, m.gate.y)).toBe(GATE);
        expect(tileAt(m, m.home.x, m.home.y)).toBe(SPAWN);
        const reach = flood(m, m.home, (t) => t !== WALL);
        expect(reach.has(m.playerStart.y * m.w + m.playerStart.x)).toBe(true);
        for (const s of m.homeSpots) expect(tileAt(m, s.x, s.y)).not.toBe(WALL);
      });

      it('keeps the outer border closed except the tunnel', () => {
        for (let x = 0; x < m.w; x++) {
          expect(tileAt(m, x, 0)).toBe(WALL);
          expect(tileAt(m, x, m.h - 1)).toBe(WALL);
        }
        for (let y = 0; y < m.h; y++) {
          const expected = y === m.tunnelRow ? PATH : WALL;
          expect(tileAt(m, 0, y)).toBe(expected);
        }
      });
    });
  }
});
