import { sfx } from './audio';

const KEY_DIRS: Record<string, number> = {
  ArrowUp: 0,
  KeyW: 0,
  ArrowRight: 1,
  KeyD: 1,
  ArrowDown: 2,
  KeyS: 2,
  ArrowLeft: 3,
  KeyA: 3,
};

export interface InputHandlers {
  onAbility: () => void;
  onPause: () => void;
}

/** Keyboard (arrows/WASD, Space, P/Esc) plus swipe gestures on a touch surface. */
export class Input {
  /** Direction the player wants to go next (-1 = none yet). */
  desired = -1;
  private swipeStart: { x: number; y: number; id: number } | null = null;
  private readonly cleanups: (() => void)[] = [];

  constructor(swipeSurface: HTMLElement, private readonly handlers: InputHandlers) {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat && !(e.code in KEY_DIRS)) return;
      sfx.unlock();
      if (e.code in KEY_DIRS) {
        this.desired = KEY_DIRS[e.code];
        e.preventDefault();
      } else if (e.code === 'Space' || e.code === 'KeyE' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        this.handlers.onAbility();
        e.preventDefault();
      } else if (e.code === 'KeyP' || e.code === 'Escape') {
        this.handlers.onPause();
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey);
    this.cleanups.push(() => window.removeEventListener('keydown', onKey));

    const onDown = (e: PointerEvent) => {
      sfx.unlock();
      if (e.pointerType === 'mouse') return;
      this.swipeStart = { x: e.clientX, y: e.clientY, id: e.pointerId };
    };
    const onMove = (e: PointerEvent) => {
      const s = this.swipeStart;
      if (!s || s.id !== e.pointerId) return;
      const dx = e.clientX - s.x;
      const dy = e.clientY - s.y;
      if (Math.hypot(dx, dy) < 22) return;
      this.desired = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0;
      // Re-anchor so a long drag can steer through several turns.
      this.swipeStart = { x: e.clientX, y: e.clientY, id: e.pointerId };
      e.preventDefault();
    };
    const onUp = (e: PointerEvent) => {
      if (this.swipeStart?.id === e.pointerId) this.swipeStart = null;
    };
    swipeSurface.addEventListener('pointerdown', onDown);
    swipeSurface.addEventListener('pointermove', onMove, { passive: false });
    swipeSurface.addEventListener('pointerup', onUp);
    swipeSurface.addEventListener('pointercancel', onUp);
    this.cleanups.push(() => {
      swipeSurface.removeEventListener('pointerdown', onDown);
      swipeSurface.removeEventListener('pointermove', onMove);
      swipeSurface.removeEventListener('pointerup', onUp);
      swipeSurface.removeEventListener('pointercancel', onUp);
    });
  }

  destroy(): void {
    this.cleanups.forEach((fn) => fn());
  }
}
