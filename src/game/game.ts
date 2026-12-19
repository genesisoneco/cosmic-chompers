import { CATEGORY_LABEL, type Body } from '../data/bodies';
import { hashString, mulberry32 } from '../lib/rng';
import { getBest, hasSeenHelp, markHelpSeen, submitScore } from '../lib/storage';
import { drawCharacter, renderPortrait } from '../render/drawBody';
import { el } from '../ui/dom';
import { showHelp } from '../ui/help';
import { sfx } from './audio';
import { THEMES, drawItems, renderBoardLayer, type Theme } from './board';
import {
  createEnemies,
  decideEnemy,
  distanceField,
  enemyCanEnter,
  resetEnemy,
  type AIContext,
  type Enemy,
} from './enemies';
import { Input } from './input';
import { CORE, DUST, PATH, generateMaze, tileAt, wrapX, type Maze } from './maze';
import { DX, DY, NONE, advance, makeMover, moverPos, opposite, reverse, type Mover } from './mover';
import { drawEnemy } from './sprites';

const STEP = 1 / 120;
const PLAYER_SPEED = 5.4;
const EXTRA_LIFE_EVERY = 10000;
const PHASES: ['scatter' | 'chase', number][] = [
  ['scatter', 5],
  ['chase', 20],
  ['scatter', 5],
  ['chase', 20],
  ['scatter', 4],
  ['chase', Infinity],
];

type State = 'ready' | 'playing' | 'dying' | 'levelClear' | 'gameOver';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
}

interface Popup {
  x: number;
  y: number;
  text: string;
  life: number;
}

interface Flare {
  x: number;
  y: number;
  radius: number;
  life: number;
  max: number;
}

export interface GameView {
  destroy(): void;
}

const enemySpeed = (level: number) => Math.min(6.3, 4.4 + 0.3 * (level - 1));
const powerSeconds = (level: number) => Math.max(3, 7.5 - 0.5 * (level - 1));

export function mountGame(root: HTMLElement, body: Body): GameView {
  return new Game(root, body);
}

type HudKey = 'score' | 'best' | 'level' | 'lives' | 'shields';

class Game implements GameView {
  private readonly ability: Body['ability'];
  private readonly theme: Theme;

  // DOM
  private readonly wrap: HTMLElement;
  private readonly stage: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly overlay: HTMLElement;
  private readonly hud: Record<HudKey, HTMLElement>;
  private readonly abilityBtn: HTMLButtonElement | null;
  private readonly pauseBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly input: Input;
  private readonly resizeObs: ResizeObserver;
  private readonly cleanups: (() => void)[] = [];

  // Board
  private maze!: Maze;
  private layer: HTMLCanvasElement | null = null;
  private ts = 24;
  private dpr = 1;
  private toExit!: Int16Array;
  private toHome!: Int16Array;
  private readonly rng = mulberry32(Date.now() >>> 0);

  // Game state
  private state: State = 'ready';
  private paused = false;
  private helpOpen = false;
  private stateTime = 0;
  private roundTime = 0;
  private clock = 0;
  private level = 1;
  private score = 0;
  private best: number;
  private lives: number;
  private shields = 0;
  private nextExtraLife = EXTRA_LIFE_EVERY;
  private itemsLeft = 0;
  private player: Mover = makeMover(10, 17);
  private enemies: Enemy[] = [];
  private phaseIdx = 0;
  private phaseTime = 0;
  private powerTime = 0;
  private powerTotal = 1;
  private chain = 0;
  private cooldown = 0;
  private cloakTime = 0;
  private boostTime = 0;
  private freezeTime = 0;
  private invulnTime = 0;
  private hitStop = 0;
  private shake = 0;
  private mouthPhase = 0;
  private particles: Particle[] = [];
  private popups: Popup[] = [];
  private flares: Flare[] = [];
  private newBest = false;

  // Loop
  private raf = 0;
  private last = 0;
  private acc = 0;
  private hudCache: Record<string, string> = {};

  constructor(
    private readonly root: HTMLElement,
    private readonly body: Body,
  ) {
    this.ability = body.ability;
    this.theme = THEMES[body.theme];
    this.best = getBest(body.id);
    this.lives = 3 + (this.ability.extraLives ?? 0);
    document.title = `${body.name} — Cosmic Chompers`;

    const portrait = document.createElement('canvas');
    renderPortrait(portrait, body.visual, 40, { mouth: 0.5, lookX: 0.3 });

    this.hud = {
      score: el('b', {}, ['0']),
      best: el('b', {}, [String(this.best)]),
      level: el('b', {}, ['1']),
      lives: el('b', {}, [String(this.lives)]),
      shields: el('span', { class: 'hud-shields' }),
    };
    this.pauseBtn = el('button', { class: 'icon-btn', type: 'button', title: 'Pause (P)', 'aria-label': 'Pause', onclick: () => this.togglePause() }, ['❚❚']);
    this.muteBtn = el('button', { class: 'icon-btn', type: 'button', title: 'Sound on/off', 'aria-label': 'Toggle sound', onclick: () => this.toggleMute() }, [sfx.isMuted ? '🔇' : '🔊']);
    const helpBtn = el('button', { class: 'icon-btn', type: 'button', title: 'How to play', 'aria-label': 'How to play', onclick: () => this.openHelp() }, ['?']);

    const header = el('header', { class: 'hud' }, [
      el('a', { class: 'btn ghost back', href: '#/' }, ['← Map']),
      el('div', { class: 'hud-who' }, [portrait, el('div', {}, [el('div', { class: 'hud-name' }, [body.name]), el('div', { class: 'hud-sub' }, [CATEGORY_LABEL[body.category], ' · ', this.theme.name])])]),
      el('div', { class: 'hud-stats' }, [
        el('div', { class: 'stat' }, [el('span', {}, ['Score']), this.hud.score]),
        el('div', { class: 'stat' }, [el('span', {}, ['Best']), this.hud.best]),
        el('div', { class: 'stat' }, [el('span', {}, ['Level']), this.hud.level]),
        el('div', { class: 'stat' }, [el('span', {}, ['Lives']), this.hud.lives]),
        this.hud.shields,
      ]),
      el('div', { class: 'hud-actions' }, [this.pauseBtn, this.muteBtn, helpBtn]),
    ]);

    this.canvas = el('canvas', { class: 'board', 'aria-label': `Maze game playing as ${body.name}` });
    this.ctx = this.canvas.getContext('2d')!;
    this.overlay = el('div', { class: 'overlay', 'aria-live': 'polite' });
    this.stage = el('div', { class: 'stage' }, [this.canvas, this.overlay]);

    const active = this.ability.active;
    this.abilityBtn = active
      ? el('button', { class: 'ability-btn', type: 'button', onclick: () => this.useAbility() }, [
          el('span', { class: 'ab-ring' }),
          el('span', { class: 'ab-text' }, [el('b', {}, [this.ability.name]), el('small', { class: 'ab-key' }, ['Space'])]),
        ])
      : null;
    const footer = el('footer', { class: 'ability-bar' }, [
      this.abilityBtn ?? el('div', { class: 'ability-passive' }, [el('b', {}, [this.ability.name]), el('small', {}, ['Passive'])]),
      el('p', { class: 'ability-desc' }, [this.ability.description]),
    ]);

    this.wrap = el('div', { class: `game theme-${body.theme}` }, [header, this.stage, footer]);
    root.replaceChildren(this.wrap);

    this.input = new Input(this.stage, {
      onAbility: () => this.useAbility(),
      onPause: () => this.togglePause(),
    });

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(this.stage);

    const onVis = () => {
      if (document.hidden && !this.paused && this.state !== 'gameOver') this.togglePause();
    };
    document.addEventListener('visibilitychange', onVis);
    this.cleanups.push(() => document.removeEventListener('visibilitychange', onVis));

    this.startLevel(1);
    this.resize();
    sfx.start();
    if (!hasSeenHelp()) this.openHelp();

    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);

    // Dev-only handle for automated checks; stripped from production builds.
    if (import.meta.env.DEV) (window as unknown as { __ccGame?: Game }).__ccGame = this;
  }

  destroy(): void {
    if (this.score > 0 && this.state !== 'gameOver') submitScore(this.body.id, this.score);
    cancelAnimationFrame(this.raf);
    this.input.destroy();
    this.resizeObs.disconnect();
    this.cleanups.forEach((fn) => fn());
    this.root.replaceChildren();
  }

  // ───────────────────────── Setup ─────────────────────────

  private startLevel(level: number) {
    this.level = level;
    this.maze = generateMaze(hashString(`${this.body.id}:${level}`));
    this.itemsLeft = this.maze.itemCount;
    this.toExit = distanceField(this.maze, this.maze.gateExit);
    this.toHome = distanceField(this.maze, this.maze.home);
    this.enemies = createEnemies(this.maze);
    this.shields = this.ability.shields ?? 0;
    this.cooldown = 0;
    this.layer = null;
    this.resetRound();
  }

  private resetRound() {
    const s = this.maze.playerStart;
    this.player = makeMover(s.x, s.y, 3);
    this.input.desired = NONE;
    this.enemies.forEach(resetEnemy);
    this.roundTime = 0;
    this.phaseIdx = 0;
    this.phaseTime = 0;
    this.powerTime = 0;
    this.cloakTime = 0;
    this.boostTime = 0;
    this.freezeTime = 0;
    this.invulnTime = 0;
    this.setState('ready');
  }

  private resize() {
    const rect = this.stage.getBoundingClientRect();
    const w = this.maze?.w ?? 21;
    const h = this.maze?.h ?? 23;
    const ts = Math.max(8, Math.floor(Math.min(rect.width / w, rect.height / h)));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (ts === this.ts && dpr === this.dpr && this.layer) return;
    this.ts = ts;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * ts * dpr);
    this.canvas.height = Math.round(h * ts * dpr);
    this.canvas.style.width = `${w * ts}px`;
    this.canvas.style.height = `${h * ts}px`;
    this.layer = null;
  }

  private ensureLayer() {
    if (!this.layer) this.layer = renderBoardLayer(this.maze, this.theme, this.ts, this.dpr, hashString(this.body.id) + this.level);
  }

  // ───────────────────────── Loop ─────────────────────────

  private frame = (now: number) => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (!this.paused && !this.helpOpen) {
      this.acc += dt;
      while (this.acc >= STEP) {
        this.update(STEP);
        this.acc -= STEP;
      }
    }
    this.render();
    this.updateHud();
    this.raf = requestAnimationFrame(this.frame);
  };

  private setState(s: State) {
    this.state = s;
    this.stateTime = 0;
    this.renderOverlay();
  }

  private update(dt: number) {
    this.clock += dt;
    this.stateTime += dt;
    this.updateEffects(dt);

    switch (this.state) {
      case 'ready':
        if (this.stateTime > 2) this.setState('playing');
        break;
      case 'playing':
        if (this.hitStop > 0) {
          this.hitStop -= dt;
          break;
        }
        this.updatePlaying(dt);
        break;
      case 'dying':
        if (this.stateTime > 1.7) {
          if (this.lives <= 0) this.gameOver();
          else this.resetRound();
        }
        break;
      case 'levelClear':
        if (this.stateTime > 2.4) this.startLevel(this.level + 1);
        break;
      case 'gameOver':
        break;
    }
  }

  private updatePlaying(dt: number) {
    this.roundTime += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.cloakTime = Math.max(0, this.cloakTime - dt);
    this.boostTime = Math.max(0, this.boostTime - dt);
    this.freezeTime = Math.max(0, this.freezeTime - dt);
    this.invulnTime = Math.max(0, this.invulnTime - dt);

    if (this.powerTime > 0) {
      this.powerTime -= dt;
      if (this.powerTime <= 0) {
        this.powerTime = 0;
        this.enemies.forEach((e) => (e.vulnerable = false));
      }
    } else {
      this.phaseTime += dt;
      const [, dur] = PHASES[this.phaseIdx];
      if (this.phaseTime >= dur && this.phaseIdx < PHASES.length - 1) {
        this.phaseIdx++;
        this.phaseTime = 0;
        for (const e of this.enemies) if (e.mode === 'active') reverse(e.m, this.maze.w);
      }
    }

    this.movePlayer(dt);
    this.eatAt();
    if (this.state !== 'playing') return;
    this.moveEnemies(dt);
    this.checkCollisions();
  }

  // ───────────────────────── Player ─────────────────────────

  private canPlayerEnter = (x: number, y: number) => tileAt(this.maze, x, y) === PATH;

  private movePlayer(dt: number) {
    const m = this.player;
    const want = this.input.desired;
    const w = this.maze.w;

    if (want >= 0 && m.dir >= 0 && want !== m.dir) {
      if (want === opposite(m.dir)) {
        reverse(m, w);
      } else if (m.t < 0.22 && this.canPlayerEnter(m.tx + DX[want], m.ty + DY[want])) {
        // Forgiving corner: just passed the junction, snap back to it.
        m.t = 0;
      } else if (m.t > 0.78) {
        const nx = wrapX(m.tx + DX[m.dir], w);
        const ny = m.ty + DY[m.dir];
        if (this.canPlayerEnter(nx + DX[want], ny + DY[want])) {
          m.tx = nx;
          m.ty = ny;
          m.t = 0;
        }
      }
    }

    const speed = PLAYER_SPEED * this.ability.speed * (this.boostTime > 0 ? 1.6 : 1);
    const before = moverPos(m);
    advance(m, speed * dt, w, this.canPlayerEnter, (mm) => {
      if (want >= 0 && this.canPlayerEnter(mm.tx + DX[want], mm.ty + DY[want])) return want;
      if (mm.dir >= 0 && this.canPlayerEnter(mm.tx + DX[mm.dir], mm.ty + DY[mm.dir])) return mm.dir;
      return NONE;
    });
    const after = moverPos(m);
    const moved = before.x !== after.x || before.y !== after.y;
    if (moved) this.mouthPhase += dt * 16;

    if (this.boostTime > 0 && moved && this.rng() < 0.6) {
      this.spawnParticle(after.x, after.y, this.body.visual.base, 0.4, 0.5);
    }
  }

  private eatAt() {
    const p = moverPos(this.player);
    const w = this.maze.w;
    this.eatTile(wrapX(Math.round(p.x), w), Math.round(p.y));
    const magnet = this.ability.magnet;
    if (magnet) {
      const r = Math.ceil(magnet);
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const tx = Math.round(p.x) + dx;
          const ty = Math.round(p.y) + dy;
          if ((tx - p.x) ** 2 + (ty - p.y) ** 2 > magnet * magnet) continue;
          if (ty < 0 || ty >= this.maze.h) continue;
          this.eatTile(wrapX(tx, w), ty, true);
        }
      }
    }
  }

  private eatTile(x: number, y: number, pulled = false) {
    const i = y * this.maze.w + x;
    const item = this.maze.items[i];
    if (!item) return;
    // The magnet only pulls stardust; cores must be touched.
    if (pulled && item === CORE) return;
    this.maze.items[i] = 0;
    this.itemsLeft--;
    if (item === DUST) {
      this.addScore(10);
      sfx.dust();
      if (pulled) this.spawnParticle(x, y, this.theme.dust, 0.3, 0.6);
    } else {
      this.addScore(50);
      sfx.core();
      this.activatePower(powerSeconds(this.level) * (this.ability.powerMult ?? 1));
      for (let k = 0; k < 14; k++) this.spawnParticle(x, y, this.theme.core, 0.6, 2.5);
    }
    if (this.itemsLeft <= 0) {
      sfx.levelClear();
      this.setState('levelClear');
    }
  }

  private activatePower(seconds: number) {
    this.powerTime = seconds;
    this.powerTotal = seconds;
    this.chain = 0;
    for (const e of this.enemies) {
      if (e.mode === 'returning') continue;
      if (!e.vulnerable && e.mode === 'active') reverse(e.m, this.maze.w);
      e.vulnerable = true;
    }
  }

  private addScore(base: number): number {
    const pts = Math.round(base * (this.ability.scoreMult ?? 1));
    this.score += pts;
    if (this.score >= this.nextExtraLife) {
      this.nextExtraLife += EXTRA_LIFE_EVERY;
      this.lives++;
      sfx.extraLife();
      const p = moverPos(this.player);
      this.popups.push({ x: p.x, y: p.y - 0.8, text: '1UP!', life: 1.4 });
    }
    return pts;
  }

  // ───────────────────────── Enemies ─────────────────────────

  private moveEnemies(dt: number) {
    const p = moverPos(this.player);
    const ai: AIContext = {
      maze: this.maze,
      player: { x: Math.round(p.x), y: Math.round(p.y), facing: this.player.facing },
      phase: PHASES[this.phaseIdx][0],
      playerHidden: this.cloakTime > 0,
      rng: this.rng,
      toExit: this.toExit,
      toHome: this.toHome,
    };
    const base = enemySpeed(this.level);
    const w = this.maze.w;
    for (const e of this.enemies) {
      if (e.mode === 'waiting') {
        if (this.roundTime >= e.releaseAt) e.mode = 'leaving';
        continue;
      }
      if (this.freezeTime > 0 && e.mode !== 'returning') continue;
      let speed = e.mode === 'returning' ? 11 : e.mode === 'leaving' ? 3.5 : e.vulnerable ? base * 0.55 : base;
      if (e.mode === 'active' && e.m.ty === this.maze.tunnelRow && (e.m.tx <= 2 || e.m.tx >= w - 3)) speed *= 0.6;
      advance(
        e.m,
        speed * dt,
        w,
        (x, y) => enemyCanEnter(this.maze, e, x, y),
        () => decideEnemy(e, ai),
        (m) => {
          if (e.mode === 'leaving' && m.tx === this.maze.gateExit.x && m.ty === this.maze.gateExit.y) {
            e.mode = 'active';
          } else if (e.mode === 'returning' && m.tx === this.maze.home.x && m.ty === this.maze.home.y) {
            e.mode = 'leaving';
            e.vulnerable = false;
          }
        },
      );
    }
  }

  private checkCollisions() {
    const p = moverPos(this.player);
    for (const e of this.enemies) {
      if (e.mode === 'waiting' || e.mode === 'returning') continue;
      const q = moverPos(e.m);
      if ((p.x - q.x) ** 2 + (p.y - q.y) ** 2 > 0.36) continue;

      if (e.vulnerable) {
        this.chompEnemy(e, q.x, q.y);
        continue;
      }
      if (this.freezeTime > 0 || this.cloakTime > 0 || this.invulnTime > 0) continue;
      if (this.shields > 0) {
        this.shields--;
        this.invulnTime = 1.5;
        e.mode = 'returning';
        sfx.shieldHit();
        this.popups.push({ x: p.x, y: p.y - 0.8, text: 'Blocked!', life: 1.2 });
        for (let k = 0; k < 16; k++) this.spawnParticle(p.x, p.y, '#9ff3ff', 0.6, 3);
        continue;
      }
      this.die();
      return;
    }
  }

  private chompEnemy(e: Enemy, x: number, y: number) {
    this.chain++;
    const pts = this.addScore(Math.min(1600, 200 * 2 ** (this.chain - 1)));
    e.mode = 'returning';
    e.vulnerable = false;
    this.popups.push({ x, y, text: String(pts), life: 1.1 });
    sfx.eatEnemy(this.chain);
    this.hitStop = 0.3;
    for (let k = 0; k < 12; k++) this.spawnParticle(x, y, '#ffffff', 0.5, 3);
  }

  private die() {
    this.lives--;
    this.shake = 0.4;
    sfx.death();
    const p = moverPos(this.player);
    for (let k = 0; k < 30; k++) this.spawnParticle(p.x, p.y, this.body.visual.base, 1.2, 4);
    this.setState('dying');
  }

  private gameOver() {
    this.newBest = submitScore(this.body.id, this.score);
    if (this.newBest) this.best = this.score;
    this.setState('gameOver');
  }

  // ───────────────────────── Abilities ─────────────────────────

  private useAbility() {
    const a = this.ability.active;
    if (!a || this.paused || this.helpOpen || this.state !== 'playing') return;
    if (this.cooldown > 0) {
      sfx.deny();
      return;
    }
    const p = moverPos(this.player);
    switch (a.kind) {
      case 'flare': {
        this.flares.push({ x: p.x, y: p.y, radius: a.power, life: 0, max: 0.6 });
        this.shake = 0.25;
        let hits = 0;
        for (const e of this.enemies) {
          if (e.mode !== 'active' && e.mode !== 'leaving') continue;
          const q = moverPos(e.m);
          if ((q.x - p.x) ** 2 + (q.y - p.y) ** 2 > a.power * a.power) continue;
          hits++;
          e.mode = 'returning';
          e.vulnerable = false;
          const pts = this.addScore(200 * hits);
          this.popups.push({ x: q.x, y: q.y, text: String(pts), life: 1.1 });
        }
        break;
      }
      case 'dash':
        if (!this.dash(a.power)) {
          sfx.deny();
          return;
        }
        break;
      case 'cloak':
        this.cloakTime = a.power;
        break;
      case 'freeze':
        this.freezeTime = a.power;
        break;
      case 'boost':
        this.boostTime = a.power;
        break;
      case 'scatter':
        this.activatePower(a.power);
        break;
    }
    this.cooldown = a.cooldown;
    sfx.ability(a.kind);
  }

  /** Instantly rolls up to `tiles` tiles. Returns false if there is no room. */
  private dash(tiles: number): boolean {
    const m = this.player;
    const w = this.maze.w;
    let bx = m.tx;
    let by = m.ty;
    if (m.dir >= 0 && m.t >= 0.5) {
      bx = wrapX(m.tx + DX[m.dir], w);
      by = m.ty + DY[m.dir];
    }
    const want = this.input.desired;
    const candidates = [want, m.dir, m.facing].filter((d) => d >= 0);
    const d = candidates.find((c) => this.canPlayerEnter(bx + DX[c], by + DY[c]));
    if (d === undefined) return false;
    let x = bx;
    let y = by;
    for (let i = 0; i < tiles; i++) {
      const nx = wrapX(x + DX[d], w);
      const ny = y + DY[d];
      if (!this.canPlayerEnter(nx, ny)) break;
      this.spawnParticle(x, y, this.body.visual.base, 0.45, 0.4);
      x = nx;
      y = ny;
      this.eatTile(x, y);
    }
    m.tx = x;
    m.ty = y;
    m.t = 0;
    m.dir = d;
    m.facing = d;
    this.invulnTime = Math.max(this.invulnTime, 0.4);
    return true;
  }

  // ───────────────────────── Effects ─────────────────────────

  private spawnParticle(x: number, y: number, color: string, life: number, speed: number) {
    const a = this.rng() * Math.PI * 2;
    const s = speed * (0.3 + this.rng() * 0.7);
    this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life, color, size: 0.06 + this.rng() * 0.08 });
  }

  private updateEffects(dt: number) {
    this.shake = Math.max(0, this.shake - dt);
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const p of this.popups) {
      p.y -= dt * 0.8;
      p.life -= dt;
    }
    this.popups = this.popups.filter((p) => p.life > 0);
    for (const f of this.flares) f.life += dt;
    this.flares = this.flares.filter((f) => f.life < f.max);
  }

  // ───────────────────────── Rendering ─────────────────────────

  private render() {
    const ctx = this.ctx;
    const ts = this.ts;
    this.ensureLayer();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const W = this.maze.w * ts;
    const H = this.maze.h * ts;
    ctx.clearRect(0, 0, W, H);

    ctx.save();
    if (this.shake > 0) {
      const s = this.shake * ts * 0.4;
      ctx.translate((this.rng() - 0.5) * s, (this.rng() - 0.5) * s);
    }
    if (this.layer) ctx.drawImage(this.layer, 0, 0, W, H);

    if (this.state === 'levelClear' && Math.floor(this.stateTime * 6) % 2 === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(0, 0, W, H);
    }

    drawItems(ctx, this.maze, this.theme, ts, this.clock);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.clip();

    const px = (x: number) => (x + 0.5) * ts;

    // Flares
    for (const f of this.flares) {
      const k = f.life / f.max;
      ctx.strokeStyle = `rgba(255,${180 - k * 120},60,${1 - k})`;
      ctx.lineWidth = ts * 0.3 * (1 - k) + 1;
      ctx.beginPath();
      ctx.arc(px(f.x), px(f.y), f.radius * ts * (0.3 + k * 0.7), 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `rgba(255,200,80,${0.25 * (1 - k)})`;
      ctx.fill();
    }

    // Enemies
    if (this.state !== 'levelClear' || this.stateTime < 0.2) {
      for (const e of this.enemies) {
        const q = moverPos(e.m);
        const bob = e.mode === 'waiting' ? Math.sin(this.clock * 4 + e.seed * 3) * 0.15 : 0;
        const dir = e.m.dir >= 0 ? e.m.dir : e.m.facing;
        let scared: 0 | 1 | 2 = 0;
        if (e.vulnerable) scared = this.powerTime < 2 ? 2 : 1;
        this.drawWrapped(q.x, (x) =>
          drawEnemy(ctx, e.kind, px(x), px(q.y + bob), ts * 0.42, {
            t: this.clock,
            dirX: DX[dir] ?? 0,
            dirY: DY[dir] ?? 0,
            scared,
            stunned: this.freezeTime > 0 && e.mode !== 'returning' && e.mode !== 'waiting',
            returning: e.mode === 'returning',
            seed: e.seed,
          }),
        );
      }
    }

    this.renderPlayer(ctx, px);

    // Particles
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(px(p.x), px(p.y), p.size * ts, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Score popups
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.round(ts * 0.6)}px system-ui, sans-serif`;
    for (const p of this.popups) {
      ctx.globalAlpha = Math.min(1, p.life * 2);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.strokeText(p.text, px(p.x), px(p.y));
      ctx.fillStyle = '#ffffff';
      ctx.fillText(p.text, px(p.x), px(p.y));
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    ctx.restore();
  }

  private renderPlayer(ctx: CanvasRenderingContext2D, px: (v: number) => number) {
    const ts = this.ts;
    const v = this.body.visual;
    const p = moverPos(this.player);
    const f = this.player.facing;
    let r = ts * (v.rings ? 0.36 : this.body.category === 'star' ? 0.5 : 0.45);
    if (v.stretch) r /= v.stretch * 0.9;

    let mouth = this.state === 'playing' && this.player.dir >= 0 ? 0.15 + 0.85 * Math.abs(Math.sin(this.mouthPhase)) : 0.25;
    let alpha = 1;
    let spin = 0;
    let dizzy = false;
    if (this.state === 'dying') {
      const k = Math.min(1, this.stateTime / 1.4);
      r *= 1 - k * 0.85;
      spin = k * Math.PI * 4;
      mouth = 0.9;
      dizzy = true;
      if (k >= 1) return;
    }
    if (this.state === 'gameOver') return;
    if (this.cloakTime > 0) alpha = 0.3 + 0.1 * Math.sin(this.clock * 12);
    if (this.invulnTime > 0 && Math.floor(this.clock * 12) % 2 === 0) alpha *= 0.4;

    this.drawWrapped(p.x, (x) => {
      const cx = px(x);
      const cy = px(p.y);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (this.ability.magnet && this.state === 'playing') {
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.setLineDash([ts * 0.15, ts * 0.2]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, this.ability.magnet * ts, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (this.shields > 0 && !v.moon) {
        ctx.strokeStyle = `rgba(150,240,255,${0.45 + 0.2 * Math.sin(this.clock * 5)})`;
        ctx.lineWidth = Math.max(1.5, ts * 0.07);
        ctx.beginPath();
        ctx.arc(cx, cy, ts * 0.62, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (spin) {
        ctx.translate(cx, cy);
        ctx.rotate(spin);
        ctx.translate(-cx, -cy);
      }
      drawCharacter(ctx, v, cx, cy, r, {
        mouth,
        lookX: DX[f] ?? 0,
        lookY: DY[f] ?? 0,
        t: this.clock,
        moon: this.shields > 0,
        dizzy,
      });
      ctx.restore();
    });
  }

  /** Draws an entity, plus a copy on the far side when it is passing through the side tunnel. */
  private drawWrapped(x: number, draw: (x: number) => void) {
    draw(x);
    if (x < 0.5) draw(x + this.maze.w);
    else if (x > this.maze.w - 1.5) draw(x - this.maze.w);
  }

  // ───────────────────────── HUD & overlays ─────────────────────────

  private setHud(key: HudKey, text: string) {
    if (this.hudCache[key] === text) return;
    this.hudCache[key] = text;
    this.hud[key].textContent = text;
  }

  private updateHud() {
    this.setHud('score', this.score.toLocaleString());
    this.setHud('best', Math.max(this.best, this.score).toLocaleString());
    this.setHud('level', String(this.level));
    this.setHud('lives', String(Math.max(0, this.lives)));
    this.setHud('shields', this.shields > 0 ? `🛡 ${this.shields}` : '');

    if (this.abilityBtn && this.ability.active) {
      const k = this.cooldown / this.ability.active.cooldown;
      this.abilityBtn.style.setProperty('--cd', k.toFixed(3));
      this.abilityBtn.classList.toggle('ready', k <= 0);
      const activeFor = Math.max(this.cloakTime, this.boostTime, this.freezeTime);
      this.abilityBtn.classList.toggle('active', activeFor > 0);
    }
    const powerPct = this.powerTime > 0 ? this.powerTime / this.powerTotal : 0;
    this.wrap.style.setProperty('--power', powerPct.toFixed(3));
    this.wrap.classList.toggle('powered', powerPct > 0);
  }

  private renderOverlay() {
    const o = this.overlay;
    o.replaceChildren();
    o.className = 'overlay';
    if (this.paused) {
      o.classList.add('show');
      o.append(
        el('div', { class: 'panel' }, [
          el('h2', {}, ['Paused']),
          el('div', { class: 'row' }, [
            el('button', { class: 'btn primary', type: 'button', onclick: () => this.togglePause() }, ['Resume']),
            el('a', { class: 'btn ghost', href: '#/' }, ['Back to map']),
          ]),
        ]),
      );
      return;
    }
    switch (this.state) {
      case 'ready':
        o.classList.add('show', 'passive');
        o.append(el('div', { class: 'banner' }, [el('small', {}, [`Level ${this.level}`]), el('strong', {}, ['Get ready!'])]));
        break;
      case 'levelClear':
        o.classList.add('show', 'passive');
        o.append(el('div', { class: 'banner' }, [el('small', {}, ['Maze cleared!']), el('strong', {}, [`Level ${this.level + 1} next`])]));
        break;
      case 'gameOver': {
        o.classList.add('show');
        const portrait = document.createElement('canvas');
        renderPortrait(portrait, this.body.visual, 96, { mouth: 0, lookY: 0.4 });
        o.append(
          el('div', { class: 'panel' }, [
            portrait,
            el('h2', {}, ['Game over']),
            el('p', { class: 'final-score' }, [this.score.toLocaleString(), ' points']),
            this.newBest
              ? el('p', { class: 'new-best' }, ['★ New best for ', this.body.name, '!'])
              : el('p', { class: 'muted' }, ['Best: ', this.best.toLocaleString()]),
            el('p', { class: 'muted' }, [`Reached level ${this.level}`]),
            el('div', { class: 'row' }, [
              el('button', { class: 'btn primary', type: 'button', onclick: () => this.restart() }, ['Play again']),
              el('a', { class: 'btn ghost', href: '#/' }, ['Pick another world']),
            ]),
          ]),
        );
        (o.querySelector('button') as HTMLButtonElement | null)?.focus();
        break;
      }
      default:
        break;
    }
  }

  private restart() {
    this.score = 0;
    this.lives = 3 + (this.ability.extraLives ?? 0);
    this.nextExtraLife = EXTRA_LIFE_EVERY;
    this.newBest = false;
    this.particles = [];
    this.popups = [];
    this.startLevel(1);
    sfx.start();
  }

  private togglePause() {
    if (this.state === 'gameOver' || this.helpOpen) return;
    this.paused = !this.paused;
    this.pauseBtn.textContent = this.paused ? '▶' : '❚❚';
    this.renderOverlay();
  }

  private toggleMute() {
    sfx.unlock();
    const muted = sfx.toggleMute();
    this.muteBtn.textContent = muted ? '🔇' : '🔊';
  }

  private openHelp() {
    if (this.helpOpen) return;
    this.helpOpen = true;
    showHelp(this.wrap, () => {
      this.helpOpen = false;
      markHelpSeen();
      this.last = performance.now();
    });
  }
}
