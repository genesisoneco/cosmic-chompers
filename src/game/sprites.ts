import type { EnemyKind } from './enemies';

const TAU = Math.PI * 2;

export interface EnemyLook {
  t: number;
  /** Heading, used for tails and eyes. */
  dirX: number;
  dirY: number;
  /** 0 = normal, 1 = scared (chompable), 2 = scared and flashing (about to recover). */
  scared: 0 | 1 | 2;
  stunned: boolean;
  returning: boolean;
  seed: number;
}

export function drawEnemy(ctx: CanvasRenderingContext2D, kind: EnemyKind, x: number, y: number, r: number, o: EnemyLook) {
  ctx.save();
  if (o.returning) {
    drawReturning(ctx, x, y, r, o);
    ctx.restore();
    return;
  }
  switch (kind) {
    case 'comet':
      drawComet(ctx, x, y, r, o);
      break;
    case 'blackhole':
      drawBlackHole(ctx, x, y, r, o);
      break;
    case 'asteroid':
      drawAsteroid(ctx, x, y, r, o);
      break;
    case 'ufo':
      drawUfo(ctx, x, y, r, o);
      break;
  }
  if (o.stunned) drawIce(ctx, x, y, r, o.t);
  ctx.restore();
}

const SCARED_FILL = ['#3550d8', '#8fa4ff'];
const FLASH_FILL = ['#dfe5ff', '#ffffff'];

function scaredColors(o: EnemyLook): [string, string] | null {
  if (o.scared === 0) return null;
  const flashOn = o.scared === 2 && Math.floor(o.t * 6) % 2 === 0;
  return (flashOn ? FLASH_FILL : SCARED_FILL) as [string, string];
}

function drawComet(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, o: EnemyLook) {
  const sc = scaredColors(o);
  const len = Math.hypot(o.dirX, o.dirY) || 1;
  const bx = -(o.dirX || 0.7) / len;
  const by = -(o.dirY || -0.7) / len;
  const px = -by;
  const py = bx;
  const tailLen = r * 2.4;
  const wiggle = Math.sin(o.t * 10 + o.seed) * r * 0.25;
  const tipX = x + bx * tailLen + px * wiggle;
  const tipY = y + by * tailLen + py * wiggle;

  const grad = ctx.createLinearGradient(x, y, tipX, tipY);
  grad.addColorStop(0, sc ? `${sc[1]}cc` : 'rgba(140,220,255,0.85)');
  grad.addColorStop(1, 'rgba(140,220,255,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x + px * r * 0.85, y + py * r * 0.85);
  ctx.quadraticCurveTo(x + bx * tailLen * 0.5 + px * r * 0.6, y + by * tailLen * 0.5 + py * r * 0.6, tipX, tipY);
  ctx.quadraticCurveTo(x + bx * tailLen * 0.5 - px * r * 0.6, y + by * tailLen * 0.5 - py * r * 0.6, x - px * r * 0.85, y - py * r * 0.85);
  ctx.closePath();
  ctx.fill();

  const head = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  head.addColorStop(0, sc ? sc[1] : '#f0fcff');
  head.addColorStop(0.5, sc ? sc[0] : '#6fcfff');
  head.addColorStop(1, sc ? sc[0] : '#1f6fc4');
  ctx.fillStyle = head;
  ctx.shadowColor = sc ? sc[1] : '#8fe0ff';
  ctx.shadowBlur = r * 0.8;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.85, 0, TAU);
  ctx.fill();
  ctx.shadowBlur = 0;
  drawEyes(ctx, x, y - r * 0.05, r * 0.85, o);
}

function drawBlackHole(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, o: EnemyLook) {
  const sc = scaredColors(o);
  const disk = (half: 'back' | 'front') => {
    const [s, e] = half === 'back' ? [Math.PI, TAU] : [0, Math.PI];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.25);
    const g = ctx.createLinearGradient(-r * 1.3, 0, r * 1.3, 0);
    const shift = (Math.sin(o.t * 3 + o.seed) + 1) / 2;
    g.addColorStop(0, sc ? sc[0] : '#7a2cff');
    g.addColorStop(0.2 + shift * 0.6, sc ? sc[1] : '#ffb347');
    g.addColorStop(1, sc ? sc[0] : '#ff4f7a');
    ctx.strokeStyle = g;
    ctx.lineWidth = r * 0.32;
    ctx.globalAlpha = half === 'back' ? 0.75 : 1;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.2, r * 0.42, 0, s, e);
    ctx.stroke();
    ctx.restore();
  };
  disk('back');
  ctx.fillStyle = sc ? sc[0] : '#07020f';
  ctx.shadowColor = sc ? sc[1] : '#ff9a3c';
  ctx.shadowBlur = r * 0.7;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.75, 0, TAU);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = sc ? sc[1] : '#ffb36b';
  ctx.lineWidth = Math.max(1, r * 0.08);
  ctx.stroke();
  drawEyes(ctx, x, y - r * 0.12, r * 0.75, o, sc ? undefined : '#ff5a5a');
  disk('front');
}

function drawAsteroid(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, o: EnemyLook) {
  const sc = scaredColors(o);
  const rot = o.t * 0.8 + o.seed;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
  g.addColorStop(0, sc ? sc[1] : '#b8a896');
  g.addColorStop(1, sc ? sc[0] : '#54473c');
  ctx.fillStyle = g;
  ctx.beginPath();
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const rr = r * (0.82 + 0.16 * Math.sin(i * 2.7 + 1.3));
    if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (const [cx, cy, cr] of [
    [0.4, 0.35, 0.18],
    [-0.45, 0.3, 0.12],
    [0.1, -0.5, 0.14],
  ]) {
    ctx.beginPath();
    ctx.arc(cx * r, cy * r, cr * r, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  drawEyes(ctx, x, y - r * 0.08, r * 0.85, o);
}

function drawUfo(ctx: CanvasRenderingContext2D, x: number, y0: number, r: number, o: EnemyLook) {
  const sc = scaredColors(o);
  const y = y0 + Math.sin(o.t * 4 + o.seed) * r * 0.08;
  // Dome
  const dome = ctx.createRadialGradient(x - r * 0.15, y - r * 0.45, r * 0.05, x, y - r * 0.2, r * 0.6);
  dome.addColorStop(0, sc ? sc[1] : '#d4fff4');
  dome.addColorStop(1, sc ? sc[0] : '#2fbf9f');
  ctx.fillStyle = dome;
  ctx.beginPath();
  ctx.arc(x, y - r * 0.05, r * 0.58, Math.PI, TAU);
  ctx.fill();
  // Saucer
  const body = ctx.createLinearGradient(x, y - r * 0.3, x, y + r * 0.45);
  body.addColorStop(0, sc ? sc[1] : '#eef2f8');
  body.addColorStop(1, sc ? sc[0] : '#6c768a');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.12, r * 1.05, r * 0.36, 0, 0, TAU);
  ctx.fill();
  // Lights
  const colors = ['#ff5a5a', '#ffd93c', '#5aff8a', '#5ac8ff', '#ff6af0'];
  for (let i = 0; i < 5; i++) {
    const on = Math.floor(o.t * 6 + i) % 5 === 0;
    ctx.fillStyle = on ? colors[i] : 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.arc(x + (i - 2) * r * 0.38, y + r * 0.2, r * 0.08, 0, TAU);
    ctx.fill();
  }
  drawEyes(ctx, x, y - r * 0.22, r * 0.55, o);
}

function drawEyes(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, o: EnemyLook, pupil = '#14081e') {
  const len = Math.hypot(o.dirX, o.dirY) || 1;
  const lx = o.dirX / len;
  const ly = o.dirY / len;
  const scared = o.scared > 0;
  for (const side of [-1, 1]) {
    const ex = x + side * r * 0.36;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex, y, r * 0.24, r * 0.28, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = pupil;
    ctx.beginPath();
    if (scared) ctx.arc(ex, y + r * 0.02, r * 0.08, 0, TAU);
    else ctx.arc(ex + lx * r * 0.1, y + ly * r * 0.1, r * 0.12, 0, TAU);
    ctx.fill();
    // Brows
    ctx.strokeStyle = '#14081e';
    ctx.lineWidth = Math.max(1, r * 0.1);
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (scared) {
      ctx.moveTo(ex - side * r * 0.22, y - r * 0.32);
      ctx.lineTo(ex + side * r * 0.12, y - r * 0.42);
    } else {
      ctx.moveTo(ex - side * r * 0.04, y - r * 0.24);
      ctx.lineTo(ex + side * r * 0.3, y - r * 0.4);
    }
    ctx.stroke();
  }
  if (scared) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1, r * 0.08);
    ctx.beginPath();
    const my = y + r * 0.55;
    for (let i = 0; i <= 6; i++) {
      const px = x - r * 0.4 + (i / 6) * r * 0.8;
      const py = my + (i % 2 === 0 ? -1 : 1) * r * 0.07;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
}

function drawReturning(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, o: EnemyLook) {
  ctx.globalAlpha = 0.5;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, 'rgba(200,170,255,0.8)');
  g.addColorStop(1, 'rgba(200,170,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;
  drawEyes(ctx, x, y, r * 0.7, { ...o, scared: 0 });
}

function drawIce(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, t: number) {
  ctx.fillStyle = 'rgba(190,235,255,0.35)';
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = Math.max(1, r * 0.07);
  ctx.beginPath();
  ctx.arc(x, y, r * 1.1, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = Math.max(1, r * 0.05);
  for (let i = 0; i < 3; i++) {
    const a = t * 0.5 + (i * TAU) / 3;
    const cx = x + Math.cos(a) * r * 0.95;
    const cy = y + Math.sin(a) * r * 0.95;
    for (let k = 0; k < 3; k++) {
      const b = (k * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(b) * r * 0.15, cy - Math.sin(b) * r * 0.15);
      ctx.lineTo(cx + Math.cos(b) * r * 0.15, cy + Math.sin(b) * r * 0.15);
      ctx.stroke();
    }
  }
}
