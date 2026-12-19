import './styles.css';
import { getBody } from './data/bodies';
import { mountGame } from './game/game';
import { mountHub } from './hub/hub';

interface View {
  destroy(): void;
}

const app = document.getElementById('app')!;
let current: View | null = null;

/**
 * Hash routes:
 *   #/             solar-system hub
 *   #/play/<id>    play as a body
 * New pages can be added to this switch as the app grows.
 */
function route() {
  const hash = location.hash.replace(/^#/, '') || '/';
  const parts = hash.split('/').filter(Boolean);

  current?.destroy();
  current = null;

  if (parts[0] === 'play' && parts[1]) {
    const body = getBody(parts[1]);
    if (body) {
      current = mountGame(app, body);
      return;
    }
    location.replace('#/');
    return;
  }
  current = mountHub(app);
}

window.addEventListener('hashchange', route);
route();
