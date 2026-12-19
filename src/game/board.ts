import type { MazeTheme } from '../data/bodies';
import { lighten } from '../lib/color';
import { mulberry32 } from '../lib/rng';
import { CORE, DUST, GATE, WALL, type Maze } from './maze';

export interface Theme {
  name: string;
  bgInner: string;
  bgOuter: string;
  wall: string;
  edge: string;
  dust: string;
  core: string;
  gate: string;
  nebula: string;
}

export const THEMES: Record<MazeTheme, Theme> = {
  solar: {
    name: 'Solar Core',
    bgInner: '#2a0c02',
    bgOuter: '#070104',
    wall: '#3d1505',
    edge: '#ffb03a',
    dust: '#fff0b3',
    core: '#ffe066',
    gate: '#ff7b3d',
    nebula: 'rgba(255,140,40,0.35)',
  },
  rocky: {
    name: 'Inner Planets',
    bgInner: '#1d0d09',
    bgOuter: '#060305',
    wall: '#33180f',
    edge: '#ff7a45',
    dust: '#ffdcb8',
    core: '#ffa36b',
    gate: '#ff5f8a',
    nebula: 'rgba(255,90,60,0.3)',
  },
  gas: {
    name: 'Gas Giants',
    bgInner: '#1b140b',
    bgOuter: '#060404',
    wall: '#2f2216',
    edge: '#e8b06a',
    dust: '#fff3dc',
    core: '#ffd08a',
    gate: '#ff9a5a',
    nebula: 'rgba(240,170,90,0.3)',
  },
  ice: {
    name: 'Ice Giants',
    bgInner: '#061a2b',
    bgOuter: '#020610',
    wall: '#0c2439',
    edge: '#5fd3ff',
    dust: '#e2f8ff',
    core: '#8ff3ff',
    gate: '#a68cff',
    nebula: 'rgba(80,190,255,0.3)',
  },
  kuiper: {
    name: 'Kuiper Belt',
    bgInner: '#0f1230',
    bgOuter: '#03040c',
    wall: '#171b3a',
    edge: '#aab8ff',
    dust: '#eef1ff',
    core: '#cdd5ff',
    gate: '#ff8ad8',
    nebula: 'rgba(150,160,255,0.3)',
  },
  nebula: {
    name: 'Interstellar',
    bgInner: '#1c0a30',
    bgOuter: '#05020c',
    wall: '#22103a',
    edge: '#d36bff',
    dust: '#ffe6ff',
    core: '#ff8af0',
    gate: '#5fe0ff',
    nebula: 'rgba(210,100,255,0.35)',
  },
};

/** Pre-renders the static parts of the board: background, stars, walls, gate and spawn nebula. */
export function renderBoardLayer(maze: Maze, theme: Theme, ts: number, dpr: number, seed: number): HTMLCanvasElement {
  const W = maze.w * ts;
  const H = maze.h * ts;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const bg = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.75);
  bg.addColorStop(0, theme.bgInner);
  bg.addColorStop(1, theme.bgOuter);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const rng = mulberry32(seed ^ 0x9e3779b9);
  for (let i = 0; i < 140; i++) {
    ctx.globalAlpha = 0.2 + rng() * 0.6;
    ctx.fillStyle = rng() < 0.15 ? theme.edge : '#ffffff';
    ctx.beginPath();
    ctx.arc(rng() * W, rng() * H, rng() * 1.2 + 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Spawn nebula glow.
  const hx = (maze.home.x + 0.5) * ts;
  const hy = (maze.home.y + 0.5) * ts;
  const neb = ctx.createRadialGradient(hx, hy, 0, hx, hy, ts * 3.6);
  neb.addColorStop(0, theme.nebula);
  neb.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = neb;
  ctx.fillRect(hx - ts * 4, hy - ts * 4, ts * 8, ts * 8);

  // Walls as neon tubes joining wall-tile centres.
  const isWall = (x: number, y: number) => x >= 0 && x < maze.w && y >= 0 && y < maze.h && maze.tiles[y * maze.w + x] === WALL;
  const path = new Path2D();
  const posts: [number, number][] = [];
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      if (!isWall(x, y)) continue;
      const cx = (x + 0.5) * ts;
      const cy = (y + 0.5) * ts;
      let linked = false;
      if (isWall(x + 1, y)) {
        path.moveTo(cx, cy);
        path.lineTo(cx + ts, cy);
        linked = true;
      }
      if (isWall(x, y + 1)) {
        path.moveTo(cx, cy);
        path.lineTo(cx, cy + ts);
        linked = true;
      }
      if (!linked && !isWall(x - 1, y) && !isWall(x, y - 1)) posts.push([cx, cy]);
    }
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = theme.edge;
  ctx.shadowBlur = ts * 0.55;
  ctx.strokeStyle = theme.edge;
  ctx.lineWidth = ts * 0.5;
  ctx.stroke(path);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = theme.wall;
  ctx.lineWidth = ts * 0.32;
  ctx.stroke(path);
  ctx.strokeStyle = lighten(theme.edge, 0.4);
  ctx.globalAlpha = 0.2;
  ctx.lineWidth = Math.max(1, ts * 0.04);
  ctx.stroke(path);
  ctx.globalAlpha = 1;

  // Lone wall posts: small square blocks, so they never read as pickups.
  for (const [cx, cy] of posts) {
    const outer = ts * 0.3;
    const inner = ts * 0.17;
    ctx.shadowColor = theme.edge;
    ctx.shadowBlur = ts * 0.5;
    ctx.fillStyle = theme.edge;
    ctx.beginPath();
    ctx.roundRect(cx - outer, cy - outer, outer * 2, outer * 2, ts * 0.08);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = theme.wall;
    ctx.beginPath();
    ctx.roundRect(cx - inner, cy - inner, inner * 2, inner * 2, ts * 0.04);
    ctx.fill();
  }

  // Gate
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      if (maze.tiles[y * maze.w + x] !== GATE) continue;
      ctx.strokeStyle = theme.gate;
      ctx.shadowColor = theme.gate;
      ctx.shadowBlur = ts * 0.4;
      ctx.lineWidth = ts * 0.14;
      ctx.beginPath();
      ctx.moveTo(x * ts - ts * 0.2, (y + 0.5) * ts);
      ctx.lineTo((x + 1) * ts + ts * 0.2, (y + 0.5) * ts);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
  }
  return canvas;
}

/** Draws remaining stardust and supernova cores. */
export function drawItems(ctx: CanvasRenderingContext2D, maze: Maze, theme: Theme, ts: number, t: number) {
  ctx.fillStyle = theme.dust;
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      const it = maze.items[y * maze.w + x];
      if (it !== DUST) continue;
      const tw = 0.75 + 0.25 * Math.sin(t * 3 + x * 1.3 + y * 0.7);
      ctx.globalAlpha = tw;
      ctx.beginPath();
      ctx.arc((x + 0.5) * ts, (y + 0.5) * ts, ts * 0.085, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      if (maze.items[y * maze.w + x] !== CORE) continue;
      drawCore(ctx, (x + 0.5) * ts, (y + 0.5) * ts, ts * (0.26 + 0.05 * Math.sin(t * 6)), theme.core, t);
    }
  }
}

function drawCore(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, t: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(t * 1.5);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 2);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r * 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  const spikes = 4;
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * Math.PI * 2;
    const rr = i % 2 === 0 ? r : r * 0.35;
    if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
