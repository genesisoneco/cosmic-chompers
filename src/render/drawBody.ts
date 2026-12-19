import type { Visual } from '../data/bodies';
import { darken, lighten } from '../lib/color';

const TAU = Math.PI * 2;

export interface CharacterOpts {
  /** 0 = closed (smile), 1 = wide open. */
  mouth?: number;
  /** Direction the character looks, each -1..1. */
  lookX?: number;
  lookY?: number;
  /** Animation clock in seconds. */
  t?: number;
  /** Draw eyes and mouth. Default true. */
  face?: boolean;
  /** Draw the glow halo for stars. Default true. */
  glow?: boolean;
  /** Draw the moon (Earth). Default true. */
  moon?: boolean;
  /** Seed so characters don't all blink in sync. */
  blinkSeed?: number;
  /** Squints the eyes (used while dying). */
  dizzy?: boolean;
}

/**
 * Draws a body as a character: a shaded sphere with surface detail, optional rings,
 * halo and moon, and a friendly face that can chomp.
 */
export function drawCharacter(
  ctx: CanvasRenderingContext2D,
  v: Visual,
  x: number,
  y: number,
  r: number,
  o: CharacterOpts = {},
): void {
  const t = o.t ?? 0;
  ctx.save();

  if (v.glow && o.glow !== false) {
    const g = ctx.createRadialGradient(x, y, r * 0.7, x, y, r * 2.2);
    g.addColorStop(0, v.glow);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 2.2, 0, TAU);
    ctx.fill();
  }

  const moonAngle = t * 1.4;
  const moonBehind = Math.sin(moonAngle) < 0;
  if (v.moon && o.moon !== false && moonBehind) drawMoon(ctx, x, y, r, moonAngle);
  if (v.rings) drawRing(ctx, v.rings.color, v.rings.tilt, x, y, r, 'back');

  drawSphere(ctx, v, x, y, r, t);

  if (o.face !== false) drawFace(ctx, x, y, r * Math.min(1, v.stretch ?? 1), o, t);

  if (v.rings) drawRing(ctx, v.rings.color, v.rings.tilt, x, y, r, 'front');
  if (v.moon && o.moon !== false && !moonBehind) drawMoon(ctx, x, y, r, moonAngle);

  ctx.restore();
}

function drawSphere(ctx: CanvasRenderingContext2D, v: Visual, x: number, y: number, r: number, t: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(v.stretch ?? 1, 1);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.clip();

  const base = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.05, 0, 0, r);
  base.addColorStop(0, lighten(v.base, 0.35));
  base.addColorStop(0.55, v.base);
  base.addColorStop(1, v.shade);
  ctx.fillStyle = base;
  ctx.fillRect(-r, -r, r * 2, r * 2);

  if (v.bands) {
    const n = v.bands.length;
    const h = (r * 2) / (n + 1);
    ctx.globalAlpha = 0.55;
    v.bands.forEach((c, i) => {
      const yc = -r + h * (i + 1);
      const wave = Math.sin(t * 0.8 + i) * r * 0.03;
      ctx.fillStyle = c;
      ctx.fillRect(-r, yc - h * 0.32 + wave, r * 2, h * 0.64);
    });
    ctx.globalAlpha = 1;
  }

  if (v.spots) {
    for (const s of v.spots) {
      // Drift features across the face to suggest rotation.
      let sx = s.x;
      if (v.spin) sx = ((((s.x + t * v.spin + 1.6) % 3.2) + 3.2) % 3.2) - 1.6;
      if (Math.abs(sx) > 1.15) continue;
      const squash = Math.sqrt(Math.max(0.05, 1 - Math.min(1, sx * sx)));
      ctx.globalAlpha = s.alpha ?? 1;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.ellipse(sx * r, s.y * r, s.r * r * squash, s.r * r, 0, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  if (v.heart) {
    ctx.fillStyle = '#f6ece0';
    ctx.globalAlpha = 0.95;
    drawHeart(ctx, -r * 0.35, r * 0.05, r * 0.42);
    ctx.globalAlpha = 1;
  }

  // Terminator shading for a 3D look.
  const shadow = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.3, 0, 0, r * 1.05);
  shadow.addColorStop(0, 'rgba(0,0,0,0)');
  shadow.addColorStop(0.75, 'rgba(0,0,0,0.12)');
  shadow.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = shadow;
  ctx.fillRect(-r, -r, r * 2, r * 2);

  // Soft specular highlight.
  const spec = ctx.createRadialGradient(-r * 0.4, -r * 0.45, 0, -r * 0.4, -r * 0.45, r * 0.45);
  spec.addColorStop(0, 'rgba(255,255,255,0.35)');
  spec.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = spec;
  ctx.fillRect(-r, -r, r * 2, r * 2);

  ctx.restore();
}

function drawHeart(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.35);
  ctx.bezierCurveTo(cx - s * 0.9, cy - s * 0.25, cx - s * 0.35, cy - s * 0.9, cx, cy - s * 0.35);
  ctx.bezierCurveTo(cx + s * 0.35, cy - s * 0.9, cx + s * 0.9, cy - s * 0.25, cx, cy + s * 0.35);
  ctx.fill();
}

function drawFace(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, o: CharacterOpts, t: number) {
  const lx = clamp(o.lookX ?? 0, -1, 1);
  const ly = clamp(o.lookY ?? 0, -1, 1);
  const fx = x + lx * r * 0.2;
  const fy = y + ly * r * 0.16;

  // Cheeks
  ctx.fillStyle = 'rgba(255,120,150,0.35)';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(fx + side * r * 0.5, fy + r * 0.16, r * 0.13, r * 0.08, 0, 0, TAU);
    ctx.fill();
  }

  // Eyes
  const seed = o.blinkSeed ?? 0;
  const blinkPhase = (t + seed * 1.7) % 4.2;
  const blinking = blinkPhase < 0.12;
  const eyeY = fy - r * 0.2;
  for (const side of [-1, 1]) {
    const ex = fx + side * r * 0.3;
    if (o.dizzy) {
      ctx.strokeStyle = '#1a0a14';
      ctx.lineWidth = Math.max(1, r * 0.07);
      ctx.beginPath();
      ctx.moveTo(ex - r * 0.1, eyeY - r * 0.1);
      ctx.lineTo(ex + r * 0.1, eyeY + r * 0.1);
      ctx.moveTo(ex + r * 0.1, eyeY - r * 0.1);
      ctx.lineTo(ex - r * 0.1, eyeY + r * 0.1);
      ctx.stroke();
      continue;
    }
    if (blinking) {
      ctx.strokeStyle = '#1a0a14';
      ctx.lineWidth = Math.max(1, r * 0.06);
      ctx.beginPath();
      ctx.arc(ex, eyeY - r * 0.02, r * 0.13, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      continue;
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, r * 0.17, r * 0.21, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#140a1e';
    ctx.beginPath();
    ctx.arc(ex + lx * r * 0.06, eyeY + ly * r * 0.07, r * 0.095, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + lx * r * 0.06 - r * 0.035, eyeY + ly * r * 0.07 - r * 0.04, r * 0.032, 0, TAU);
    ctx.fill();
  }

  // Mouth
  const m = clamp(o.mouth ?? 0, 0, 1);
  const my = fy + r * 0.3;
  if (m > 0.08) {
    const rx = r * (0.2 + 0.08 * m);
    const ry = r * 0.3 * m;
    ctx.fillStyle = '#3b0a1a';
    ctx.beginPath();
    ctx.ellipse(fx, my, rx, ry, 0, 0, TAU);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(fx, my, rx, ry, 0, 0, TAU);
    ctx.clip();
    ctx.fillStyle = '#e45a72';
    ctx.beginPath();
    ctx.ellipse(fx, my + ry * 0.75, rx * 0.7, ry * 0.5, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  } else {
    ctx.strokeStyle = '#2a0a12';
    ctx.lineWidth = Math.max(1, r * 0.07);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(fx, my - r * 0.1, r * 0.2, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();
  }
}

function drawRing(
  ctx: CanvasRenderingContext2D,
  color: string,
  tilt: number,
  x: number,
  y: number,
  r: number,
  half: 'back' | 'front',
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  const [start, end] = half === 'back' ? [Math.PI, TAU] : [0, Math.PI];
  ctx.lineCap = 'butt';
  ctx.strokeStyle = darken(color, 0.15);
  ctx.lineWidth = r * 0.3;
  ctx.globalAlpha = half === 'back' ? 0.7 : 0.95;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.75, r * 0.45, 0, start, end);
  ctx.stroke();
  ctx.strokeStyle = lighten(color, 0.2);
  ctx.lineWidth = r * 0.12;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 2.05, r * 0.55, 0, start, end);
  ctx.stroke();
  ctx.restore();
}

function drawMoon(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, a: number) {
  const mx = x + Math.cos(a) * r * 1.65;
  const my = y + Math.sin(a) * r * 0.55 - r * 0.15;
  const mr = Math.max(1.2, r * 0.27);
  const g = ctx.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, mr * 0.1, mx, my, mr);
  g.addColorStop(0, '#f0f0f0');
  g.addColorStop(1, '#8a8a8a');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(mx, my, mr, 0, TAU);
  ctx.fill();
}

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

/** Renders a static portrait into a small canvas (used for roster chips and the HUD). */
export function renderPortrait(canvas: HTMLCanvasElement, v: Visual, cssSize: number, opts: CharacterOpts = {}) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(cssSize * dpr);
  canvas.height = Math.round(cssSize * dpr);
  canvas.style.width = `${cssSize}px`;
  canvas.style.height = `${cssSize}px`;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssSize, cssSize);
  const hasRing = !!v.rings;
  const r = cssSize * (hasRing ? 0.24 : v.glow ? 0.3 : 0.36) / Math.max(1, v.stretch ?? 1);
  drawCharacter(ctx, v, cssSize / 2, cssSize / 2, r, { mouth: 0, ...opts });
}
