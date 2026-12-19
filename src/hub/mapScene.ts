import { BODIES, HOST_STARS, getBody, type Body, type HostStar, type MapView, type Orbit, type Visual } from '../data/bodies';
import { mulberry32 } from '../lib/rng';
import { drawCharacter } from '../render/drawBody';

const TAU = Math.PI * 2;

export interface Cam {
  x: number;
  y: number;
  zoom: number;
}

export interface Placed {
  id: string;
  name: string;
  kind: 'body' | 'host' | 'sun-link';
  body?: Body;
  host?: HostStar;
  visual: Visual;
  x: number;
  y: number;
  /** World radius. */
  size: number;
  /** Direction of travel for the character's gaze. */
  lookX: number;
  lookY: number;
  sub: string;
}

/** World radius that frames each view. */
export const FIT_RADIUS: Record<MapView, number> = { solar: 520, beyond: 500 };

const SUN_LINK_VISUAL: Visual = { base: '#ffc93c', shade: '#ff7300', glow: 'rgba(255,190,60,0.55)' };

function hostById(id: string): HostStar | undefined {
  return HOST_STARS.find((h) => h.id === id);
}

function orbitOffset(o: Orbit, t: number): { x: number; y: number } {
  const theta = o.phase + (TAU * t) / o.period;
  const e = o.ecc ?? 0;
  const r = (o.radius * (1 - e * e)) / (1 + e * Math.cos(theta));
  const a = theta + (o.peri ?? 0);
  return { x: r * Math.cos(a), y: r * Math.sin(a) };
}

/** World position of a body, host star or the Sun at map time t. */
export function anchorPos(id: string | undefined, t: number): { x: number; y: number } {
  if (!id) return { x: 0, y: 0 };
  const body = getBody(id);
  if (body) {
    if (body.home) return body.home;
    if (body.orbit) {
      const p = anchorPos(body.orbit.parent, t);
      const off = orbitOffset(body.orbit, t);
      return { x: p.x + off.x, y: p.y + off.y };
    }
  }
  const host = hostById(id);
  if (host) return host.home;
  return { x: 0, y: 0 };
}

export function placeAll(view: MapView, t: number): Placed[] {
  const out: Placed[] = [];
  if (view === 'beyond') {
    out.push({
      id: 'sun-link',
      name: 'Our Sun',
      kind: 'sun-link',
      visual: SUN_LINK_VISUAL,
      x: 0,
      y: 0,
      size: 10,
      lookX: 0,
      lookY: 0,
      sub: 'Back to the Solar System',
    });
    for (const h of HOST_STARS) {
      out.push({ id: h.id, name: h.name, kind: 'host', host: h, visual: h.visual, x: h.home.x, y: h.home.y, size: h.size, lookX: 0, lookY: 0.3, sub: h.distance });
    }
  }
  for (const b of BODIES) {
    if (b.view !== view) continue;
    const p = anchorPos(b.id, t);
    let lookX = 0;
    let lookY = 0.3;
    if (b.orbit) {
      const q = anchorPos(b.id, t + 0.05);
      const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      lookX = ((q.x - p.x) / len) * 0.7;
      lookY = ((q.y - p.y) / len) * 0.7;
    }
    out.push({ id: b.id, name: b.name, kind: 'body', body: b, visual: b.visual, x: p.x, y: p.y, size: b.size, lookX, lookY, sub: b.distance ?? '' });
  }
  return out;
}

/** How far below the centre a label must sit to clear the body and any rings. */
function labelDrop(v: Visual, r: number): number {
  if (!v.rings) return r;
  const tilt = v.rings.tilt;
  return Math.max(r, Math.abs(Math.sin(tilt)) * r * 2.05 + Math.abs(Math.cos(tilt)) * r * 0.55 + r * 0.1);
}

export function screenRadius(p: Placed, zoom: number): number {
  return Math.max(p.size * zoom, p.kind === 'body' ? 3.5 : 3);
}

interface BeltRock {
  r: number;
  a: number;
  s: number;
  alpha: number;
}

interface BgStar {
  x: number;
  y: number;
  r: number;
  a: number;
  tw: number;
}

export class MapScene {
  private readonly asteroids: BeltRock[];
  private readonly kuiper: BeltRock[];
  private readonly stars: BgStar[];

  constructor() {
    const rng = mulberry32(20261219);
    const belt = (n: number, r0: number, r1: number, size: number) =>
      Array.from({ length: n }, () => ({ r: r0 + rng() * (r1 - r0), a: rng() * TAU, s: size * (0.4 + rng() * 0.8), alpha: 0.25 + rng() * 0.5 }));
    this.asteroids = belt(320, 166, 202, 1.6);
    this.kuiper = belt(420, 430, 515, 1.8);
    this.stars = Array.from({ length: 380 }, () => ({ x: rng(), y: rng(), r: rng() * 1.3 + 0.2, a: 0.2 + rng() * 0.7, tw: rng() * TAU }));
  }

  draw(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    cam: Cam,
    view: MapView,
    t: number,
    placed: Placed[],
    selectedId: string | null,
    hoveredId: string | null,
  ) {
    const sx = (x: number) => (x - cam.x) * cam.zoom + w / 2;
    const sy = (y: number) => (y - cam.y) * cam.zoom + h / 2;

    // Background
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
    bg.addColorStop(0, view === 'solar' ? '#10132e' : '#1a0d2e');
    bg.addColorStop(1, '#03040b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    this.drawNebulae(ctx, w, h, cam, view);
    for (const s of this.stars) {
      const px = (((s.x * w - cam.x * cam.zoom * 0.04) % w) + w) % w;
      const py = (((s.y * h - cam.y * cam.zoom * 0.04) % h) + h) % h;
      ctx.globalAlpha = s.a * (0.7 + 0.3 * Math.sin(t * 1.5 + s.tw));
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(px, py, s.r, s.r);
    }
    ctx.globalAlpha = 1;

    if (view === 'solar') this.drawSolarExtras(ctx, cam, t, sx, sy, selectedId);
    else this.drawBeyondExtras(ctx, cam, t, sx, sy, placed, selectedId);

    // Selection / hover rings (behind bodies)
    for (const p of placed) {
      if (p.id !== selectedId && p.id !== hoveredId) continue;
      const r = screenRadius(p, cam.zoom) * (p.visual.rings ? 2.3 : p.visual.glow ? 1.25 : 1) + 7;
      ctx.save();
      ctx.translate(sx(p.x), sy(p.y));
      ctx.rotate(t * 0.6);
      ctx.strokeStyle = p.id === selectedId ? 'rgba(255,230,120,0.95)' : 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // Bodies: biggest first so small ones stay visible on top.
    const order = [...placed].sort((a, b) => b.size - a.size);
    order.forEach((p, i) => {
      const r = screenRadius(p, cam.zoom);
      const x = sx(p.x);
      const y = sy(p.y);
      if (x < -r * 3 || x > w + r * 3 || y < -r * 3 || y > h + r * 3) return;
      const chomp = Math.max(0, Math.sin(t * 2.2 + i * 1.7)) * 0.7;
      drawCharacter(ctx, p.visual, x, y, r, {
        face: r >= 6,
        mouth: p.kind === 'body' ? chomp : 0,
        lookX: p.lookX,
        lookY: p.lookY,
        t,
        blinkSeed: i,
      });
    });

    // Labels
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    // Planets around other stars sit too close to their star to label separately until you zoom in.
    const crowded = (p: Placed) => view === 'beyond' && !!p.body?.orbit && p.body.orbit.radius * cam.zoom < 48;
    const hiddenPlanets = new Map<string, string>();
    for (const p of placed) {
      if (crowded(p) && p.id !== selectedId && p.id !== hoveredId) hiddenPlanets.set(p.body!.orbit!.parent!, p.name);
    }
    for (const p of placed) {
      const emphasis = p.id === selectedId || p.id === hoveredId;
      if (crowded(p) && !emphasis) continue;
      const r = screenRadius(p, cam.zoom);
      const x = sx(p.x);
      const y = sy(p.y) + labelDrop(p.visual, r) + 6;
      if (x < -60 || x > w + 60 || y < -20 || y > h + 20) continue;
      const small = p.kind !== 'body' || p.body?.category === 'dwarf' || p.body?.category === 'exoplanet';
      ctx.font = `${emphasis ? 700 : 600} ${small ? 11 : 13}px system-ui, sans-serif`;
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(3,4,11,0.85)';
      ctx.fillStyle = emphasis ? '#ffe680' : p.kind === 'body' ? 'rgba(235,240,255,0.9)' : 'rgba(200,205,230,0.7)';
      ctx.strokeText(p.name, x, y);
      ctx.fillText(p.name, x, y);
      if (view === 'beyond' && p.sub && (p.kind !== 'body' || p.body?.home)) {
        const planet = hiddenPlanets.get(p.id);
        const lines = planet ? [p.sub, `+ planet ${planet}`] : [p.sub];
        ctx.font = '500 10px system-ui, sans-serif';
        lines.forEach((line, i) => {
          ctx.fillStyle = i === 0 ? 'rgba(190,195,230,0.65)' : 'rgba(227,166,255,0.85)';
          ctx.strokeText(line, x, y + 14 + i * 12);
          ctx.fillText(line, x, y + 14 + i * 12);
        });
      }
    }
  }

  private drawNebulae(ctx: CanvasRenderingContext2D, w: number, h: number, cam: Cam, view: MapView) {
    const blobs =
      view === 'solar'
        ? [
            [0.15, 0.2, 'rgba(90,60,200,0.10)'],
            [0.85, 0.75, 'rgba(40,120,200,0.08)'],
          ]
        : [
            [0.2, 0.3, 'rgba(200,60,200,0.12)'],
            [0.8, 0.6, 'rgba(60,90,220,0.12)'],
            [0.5, 0.9, 'rgba(220,80,120,0.08)'],
          ];
    for (const [fx, fy, color] of blobs as [number, number, string][]) {
      const x = fx * w - cam.x * cam.zoom * 0.02;
      const y = fy * h - cam.y * cam.zoom * 0.02;
      const r = Math.max(w, h) * 0.45;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
  }

  private drawSolarExtras(
    ctx: CanvasRenderingContext2D,
    cam: Cam,
    t: number,
    sx: (x: number) => number,
    sy: (y: number) => number,
    selectedId: string | null,
  ) {
    // Orbits
    for (const b of BODIES) {
      if (b.view !== 'solar' || !b.orbit) continue;
      this.strokeOrbit(ctx, b.orbit, { x: 0, y: 0 }, cam, sx, sy, b.id === selectedId, b.category === 'dwarf');
    }
    // Belts
    const drawBelt = (rocks: BeltRock[], speed: number, color: string) => {
      ctx.fillStyle = color;
      for (const rock of rocks) {
        const a = rock.a + (t * speed) / Math.pow(rock.r / 100, 1.5);
        const x = sx(Math.cos(a) * rock.r);
        const y = sy(Math.sin(a) * rock.r);
        const s = Math.max(0.8, rock.s * Math.min(cam.zoom, 2));
        ctx.globalAlpha = rock.alpha;
        ctx.fillRect(x, y, s, s);
      }
      ctx.globalAlpha = 1;
    };
    drawBelt(this.asteroids, 0.05, '#c9b9a4');
    drawBelt(this.kuiper, 0.05, '#a9b8ff');

    if (cam.zoom > 0.45) {
      ctx.font = '600 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(200,190,170,0.45)';
      ctx.fillText('ASTEROID BELT', sx(0), sy(-208));
      ctx.fillStyle = 'rgba(170,185,255,0.45)';
      ctx.fillText('KUIPER BELT', sx(0), sy(-522));
    }
  }

  private drawBeyondExtras(
    ctx: CanvasRenderingContext2D,
    cam: Cam,
    t: number,
    sx: (x: number) => number,
    sy: (y: number) => number,
    placed: Placed[],
    selectedId: string | null,
  ) {
    // Dashed sight-lines from the Sun to each star system.
    ctx.save();
    ctx.setLineDash([4, 8]);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(200,190,255,0.16)';
    for (const p of placed) {
      if (p.kind === 'sun-link' || (p.kind === 'body' && !p.body?.home)) continue;
      ctx.beginPath();
      ctx.moveTo(sx(0), sy(0));
      ctx.lineTo(sx(p.x), sy(p.y));
      ctx.stroke();
    }
    ctx.restore();

    for (const b of BODIES) {
      if (b.view !== 'beyond' || !b.orbit) continue;
      this.strokeOrbit(ctx, b.orbit, anchorPos(b.orbit.parent, t), cam, sx, sy, b.id === selectedId, false);
    }

    // TRAPPIST-1's other six planets, and Sirius B.
    const trappist = anchorPos('trappist-1', t);
    const extra = [14, 19, 24, 36, 42, 48];
    extra.forEach((r, i) => {
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(sx(trappist.x), sy(trappist.y), r * cam.zoom, 0, TAU);
      ctx.stroke();
      const a = i * 1.9 + (t * TAU) / (3 + i * 2.2);
      ctx.fillStyle = ['#b78a6a', '#c9a27e', '#7f9aa8', '#8aa9c0', '#9fb3c7', '#b0b8c8'][i];
      ctx.beginPath();
      ctx.arc(sx(trappist.x + Math.cos(a) * r), sy(trappist.y + Math.sin(a) * r), Math.max(1.5, 2.6 * cam.zoom), 0, TAU);
      ctx.fill();
    });
    const sirius = anchorPos('sirius', t);
    const sa = (t * TAU) / 30;
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#cfe0ff';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(sx(sirius.x + Math.cos(sa) * 34), sy(sirius.y + Math.sin(sa) * 34), Math.max(1.5, 2.2 * cam.zoom), 0, TAU);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  private strokeOrbit(
    ctx: CanvasRenderingContext2D,
    o: Orbit,
    parent: { x: number; y: number },
    cam: Cam,
    sx: (x: number) => number,
    sy: (y: number) => number,
    selected: boolean,
    faint: boolean,
  ) {
    const e = o.ecc ?? 0;
    const peri = o.peri ?? 0;
    const cx = parent.x - o.radius * e * Math.cos(peri);
    const cy = parent.y - o.radius * e * Math.sin(peri);
    ctx.strokeStyle = selected ? 'rgba(255,230,120,0.55)' : faint ? 'rgba(170,185,255,0.10)' : 'rgba(255,255,255,0.11)';
    ctx.lineWidth = selected ? 1.6 : 1;
    ctx.beginPath();
    ctx.ellipse(sx(cx), sy(cy), o.radius * cam.zoom, o.radius * Math.sqrt(1 - e * e) * cam.zoom, peri, 0, TAU);
    ctx.stroke();
  }
}
