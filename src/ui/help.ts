import { ENEMY_INFO, ENEMY_KINDS } from '../game/enemies';
import { drawEnemy } from '../game/sprites';
import { el } from './dom';

/** Opens the how-to-play modal inside `container`. Resolves when it is closed. */
export function showHelp(container: HTMLElement, onClose?: () => void): () => void {
  const enemies = ENEMY_KINDS.map((kind) => {
    const icon = document.createElement('canvas');
    const size = 44;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    icon.width = size * dpr;
    icon.height = size * dpr;
    icon.style.width = `${size}px`;
    icon.style.height = `${size}px`;
    const ctx = icon.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawEnemy(ctx, kind, size / 2, size / 2, size * 0.3, {
        t: 0.4,
        dirX: -1,
        dirY: 0,
        scared: 0,
        stunned: false,
        returning: false,
        seed: 0,
      });
    }
    return el('li', { class: 'enemy-row' }, [icon, el('div', {}, [el('b', {}, [ENEMY_INFO[kind].name]), ' — ', ENEMY_INFO[kind].how])]);
  });

  const close = () => {
    modal.remove();
    window.removeEventListener('keydown', onKey, true);
    onClose?.();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };

  const modal = el('div', { class: 'modal-backdrop', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'How to play' }, [
    el('div', { class: 'modal help' }, [
      el('h2', {}, ['How to play']),
      el('div', { class: 'help-grid' }, [
        el('section', {}, [
          el('h3', {}, ['Goal']),
          el('p', {}, ['Pick any world on the map and play as it. Chomp all the ', el('span', { class: 'dust-dot' }), ' stardust in the maze to clear the level.']),
          el('p', {}, ['Grab a ', el('span', { class: 'core-star' }, ['✦']), ' supernova core to make enemies panic — then chomp them for big points!']),
          el('h3', {}, ['Controls']),
          el('ul', { class: 'controls' }, [
            el('li', {}, [el('kbd', {}, ['←↑↓→']), ' or ', el('kbd', {}, ['WASD']), ' to move']),
            el('li', {}, [el('kbd', {}, ['Space']), ' to use your world\u2019s ability']),
            el('li', {}, [el('kbd', {}, ['P']), ' or ', el('kbd', {}, ['Esc']), ' to pause']),
            el('li', {}, ['On a phone or tablet: ', el('b', {}, ['swipe']), ' to move, tap the ability button']),
          ]),
        ]),
        el('section', {}, [el('h3', {}, ['Watch out for']), el('ul', { class: 'enemies' }, enemies)]),
      ]),
      el('p', { class: 'help-tip' }, ['Every world has its own power — the Sun can flare, Saturn\u2019s rings block a hit, Uranus can roll. Check each world\u2019s card on the map.']),
      el('button', { class: 'btn primary', type: 'button', onclick: close }, ['Let\u2019s go!']),
    ]),
  ]);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });
  window.addEventListener('keydown', onKey, true);
  container.appendChild(modal);
  (modal.querySelector('button') as HTMLButtonElement | null)?.focus();
  return close;
}
