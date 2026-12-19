import { isMuted, setMuted } from '../lib/storage';

/** Tiny synthesizer for original, generated sound effects. */
class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private muted = isMuted();
  private lastDust = 0;
  private dustFlip = false;

  /** Must be called from a user gesture before sounds can play. */
  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.35;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  get isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    setMuted(this.muted);
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.35;
    return this.muted;
  }

  private tone(
    freq: number,
    dur: number,
    opts: { type?: OscillatorType; to?: number; delay?: number; vol?: number; attack?: number } = {},
  ) {
    const ctx = this.ctx;
    if (!ctx || !this.master || this.muted) return;
    const t0 = ctx.currentTime + (opts.delay ?? 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, t0 + dur);
    const vol = opts.vol ?? 0.3;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + (opts.attack ?? 0.01));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  private noise(dur: number, opts: { delay?: number; vol?: number; freq?: number } = {}) {
    const ctx = this.ctx;
    if (!ctx || !this.master || this.muted) return;
    const t0 = ctx.currentTime + (opts.delay ?? 0);
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = opts.freq ?? 1200;
    const gain = ctx.createGain();
    gain.gain.value = opts.vol ?? 0.4;
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
  }

  dust() {
    const now = performance.now();
    if (now - this.lastDust < 70) return;
    this.lastDust = now;
    this.dustFlip = !this.dustFlip;
    this.tone(this.dustFlip ? 880 : 1046, 0.05, { type: 'triangle', vol: 0.12 });
  }

  core() {
    this.tone(330, 0.35, { type: 'sawtooth', to: 1320, vol: 0.15 });
    this.tone(660, 0.35, { type: 'sine', to: 1760, vol: 0.12, delay: 0.05 });
  }

  eatEnemy(chain: number) {
    const base = 440 * Math.pow(1.25, chain);
    [0, 0.06, 0.12].forEach((d, i) => this.tone(base * (1 + i * 0.5), 0.12, { type: 'square', vol: 0.1, delay: d }));
  }

  death() {
    this.tone(700, 1.1, { type: 'triangle', to: 60, vol: 0.25 });
    this.noise(0.6, { delay: 0.3, vol: 0.2, freq: 400 });
  }

  levelClear() {
    [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.22, { type: 'triangle', vol: 0.18, delay: i * 0.09 }));
  }

  start() {
    // A short original "launch" motif.
    [392, 523, 494, 659, 587, 784].forEach((f, i) => this.tone(f, 0.18, { type: 'square', vol: 0.08, delay: i * 0.12 }));
    this.noise(0.5, { delay: 0.75, vol: 0.12, freq: 800 });
  }

  ability(kind: string) {
    switch (kind) {
      case 'flare':
        this.noise(0.5, { vol: 0.5, freq: 600 });
        this.tone(200, 0.5, { type: 'sawtooth', to: 900, vol: 0.12 });
        break;
      case 'dash':
        this.noise(0.18, { vol: 0.4, freq: 2500 });
        break;
      case 'freeze':
        [1568, 2093, 2637].forEach((f, i) => this.tone(f, 0.25, { type: 'sine', vol: 0.12, delay: i * 0.05 }));
        break;
      case 'boost':
        this.tone(300, 0.4, { type: 'sawtooth', to: 1200, vol: 0.12 });
        break;
      default:
        this.tone(600, 0.4, { type: 'sine', to: 200, vol: 0.18 });
        this.noise(0.4, { vol: 0.15, freq: 1000 });
    }
  }

  deny() {
    this.tone(160, 0.12, { type: 'square', vol: 0.08 });
  }

  shieldHit() {
    this.tone(1200, 0.3, { type: 'triangle', to: 300, vol: 0.2 });
  }

  extraLife() {
    [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.15, { type: 'triangle', vol: 0.15, delay: i * 0.07 }));
  }
}

export const sfx = new Sfx();
