import { BODIES, getBody, type Body, type MapView } from '../data/bodies';
import { hasSeenHelp, markHelpSeen } from '../lib/storage';
import { drawCharacter, renderPortrait } from '../render/drawBody';
import { el } from '../ui/dom';
import { showHelp } from '../ui/help';
import { buildInfoPanel } from './infoPanel';
import { FIT_RADIUS, MapScene, anchorPos, placeAll, screenRadius, type Cam, type Placed } from './mapScene';

export interface HubView {
  destroy(): void;
}

// Remembered between visits so coming back from a game keeps your place.
const memory: { view: MapView; selected: string | null; cam: Cam | null; time: number } = {
  view: 'solar',
  selected: null,
  cam: null,
  time: 0,
};

const ROSTER_GROUPS: { label: string; filter: (b: Body) => boolean }[] = [
  { label: 'Star', filter: (b) => b.id === 'sun' },
  { label: 'Planets', filter: (b) => b.category === 'planet' },
  { label: 'Dwarf planets', filter: (b) => b.category === 'dwarf' },
  { label: 'Beyond', filter: (b) => b.view === 'beyond' },
];

export function mountHub(root: HTMLElement): HubView {
  document.title = 'Cosmic Chompers — pick a world';
  const scene = new MapScene();
  const canvas = el('canvas', { class: 'map-canvas', 'aria-label': 'Animated map of the Solar System. Use the list below to pick a world.' });
  const ctx = canvas.getContext('2d')!;
  const tooltip = el('div', { class: 'map-tooltip', 'aria-hidden': 'true' });
  const panel = el('aside', { class: 'info-panel', 'aria-live': 'polite' });

  let view: MapView = memory.view;
  let selected: string | null = memory.selected;
  let hovered: string | null = null;
  let t = memory.time;
  let w = 1;
  let h = 1;
  let dpr = 1;
  let cam: Cam = memory.cam ?? { x: 0, y: 0, zoom: 1 };
  let target: Cam = { ...cam };
  let follow = !!selected;
  let placed: Placed[] = [];
  let portrait: HTMLCanvasElement | null = null;
  let raf = 0;
  let last = performance.now();
  let needsFit = !memory.cam;

  // ── Top bar ──
  const viewButtons = (['solar', 'beyond'] as MapView[]).map((v) =>
    el('button', { class: 'seg', type: 'button', role: 'tab', 'data-view': v, onclick: () => setView(v, true) }, [v === 'solar' ? '☀ Solar System' : '✦ Beyond']),
  );
  const top = el('header', { class: 'hub-top' }, [
    el('div', { class: 'brand' }, [el('h1', {}, ['Cosmic Chompers']), el('p', {}, ['Pick a world · chomp the stardust · dodge the comets'])]),
    el('div', { class: 'view-toggle', role: 'tablist', 'aria-label': 'Map view' }, viewButtons),
    el('div', { class: 'hub-actions' }, [el('button', { class: 'btn ghost', type: 'button', onclick: () => openHelp() }, ['How to play'])]),
  ]);

  // ── Roster ──
  const chips = new Map<string, HTMLButtonElement>();
  const roster = el(
    'nav',
    { class: 'roster', 'aria-label': 'All worlds' },
    ROSTER_GROUPS.map((g) =>
      el('div', { class: 'roster-group' }, [
        el('span', { class: 'roster-label' }, [g.label]),
        el(
          'div',
          { class: 'roster-items' },
          BODIES.filter(g.filter).map((b) => {
            const icon = document.createElement('canvas');
            renderPortrait(icon, b.visual, 30, { mouth: 0.3, face: true });
            const chip = el('button', { class: 'roster-chip', type: 'button', 'aria-pressed': 'false', onclick: () => select(b.id, true) }, [icon, el('span', {}, [b.name])]);
            chips.set(b.id, chip);
            return chip;
          }),
        ),
      ]),
    ),
  );
  const hint = el('div', { class: 'map-hint' }, ['Drag to look around · scroll or pinch to zoom · click a world to play']);

  const wrap = el('div', { class: 'hub' }, [canvas, top, hint, panel, tooltip, roster]);
  root.replaceChildren(wrap);

  // ── View & selection ──
  function fitTarget(v: MapView): Cam {
    const zoom = Math.min(w, h * 1.15) / (FIT_RADIUS[v] * 2.05);
    return { x: 0, y: 0, zoom };
  }

  function setView(v: MapView, refit: boolean) {
    const changed = v !== view;
    view = v;
    memory.view = v;
    viewButtons.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.view === v)));
    wrap.classList.toggle('beyond', v === 'beyond');
    if (changed || refit) {
      if (changed && selected && getBody(selected)?.view !== v) select(null, false);
      follow = false;
      target = fitTarget(v);
      if (changed) {
        cam = { ...target, zoom: target.zoom * 0.7 };
      }
    }
  }

  function select(id: string | null, focus: boolean) {
    selected = id;
    memory.selected = id;
    chips.forEach((c, cid) => c.setAttribute('aria-pressed', String(cid === id)));
    if (!id) {
      panel.classList.remove('open');
      panel.replaceChildren();
      portrait = null;
      follow = false;
      return;
    }
    const body = getBody(id);
    if (!body) return;
    if (body.view !== view) setView(body.view, false);
    const built = buildInfoPanel(body, () => select(null, false));
    panel.replaceChildren(built.node);
    panel.classList.add('open');
    portrait = built.portrait;
    sizePortrait();
    if (focus) {
      follow = true;
      target.zoom = Math.min(5, Math.max(0.6, 34 / body.size));
      chips.get(id)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    }
  }

  function sizePortrait() {
    if (!portrait) return;
    const size = 112;
    portrait.width = size * dpr;
    portrait.height = size * dpr;
    portrait.style.width = `${size}px`;
    portrait.style.height = `${size}px`;
  }

  function panelOffset(): { x: number; y: number } {
    if (!panel.classList.contains('open')) return { x: 0, y: 0 };
    const r = panel.getBoundingClientRect();
    if (r.width < w * 0.75) return { x: r.width / 2, y: 0 };
    return { x: 0, y: Math.min(r.height, h * 0.6) / 2 };
  }

  // ── Pointer input ──
  const pointers = new Map<number, { x: number; y: number }>();
  let drag: { x: number; y: number; camX: number; camY: number; moved: boolean } | null = null;
  let pinch: { dist: number; zoom: number } | null = null;

  const toWorld = (px: number, py: number) => ({ x: (px - w / 2) / cam.zoom + cam.x, y: (py - h / 2) / cam.zoom + cam.y });

  function hitTest(px: number, py: number): Placed | null {
    let best: Placed | null = null;
    let bestD = Infinity;
    for (const p of placed) {
      const x = (p.x - cam.x) * cam.zoom + w / 2;
      const y = (p.y - cam.y) * cam.zoom + h / 2;
      const r = Math.max(screenRadius(p, cam.zoom) * 1.15, 14);
      const d = Math.hypot(px - x, py - y);
      if (d <= r && d - r < bestD) {
        bestD = d - r;
        best = p;
      }
    }
    return best;
  }

  function activate(p: Placed | null) {
    if (!p) {
      select(null, false);
      return;
    }
    if (p.kind === 'sun-link') {
      setView('solar', true);
      return;
    }
    if (p.kind === 'host') {
      const planet = BODIES.find((b) => b.orbit?.parent === p.id);
      if (planet) select(planet.id, true);
      return;
    }
    select(p.id, true);
  }

  function zoomAt(px: number, py: number, factor: number) {
    const before = toWorld(px, py);
    const zoom = Math.min(8, Math.max(0.2, cam.zoom * factor));
    cam.zoom = zoom;
    const after = toWorld(px, py);
    cam.x += before.x - after.x;
    cam.y += before.y - after.y;
    target = { ...cam };
    follow = false;
  }

  const localPos = (e: PointerEvent | WheelEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    const p = localPos(e);
    pointers.set(e.pointerId, p);
    if (pointers.size === 1) {
      drag = { x: p.x, y: p.y, camX: cam.x, camY: cam.y, moved: false };
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom: cam.zoom };
      if (drag) drag.moved = true;
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = localPos(e);
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, p);
    if (pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      zoomAt(mid.x, mid.y, (pinch.zoom * (dist / pinch.dist)) / cam.zoom);
      return;
    }
    if (drag && pointers.has(e.pointerId)) {
      const dx = p.x - drag.x;
      const dy = p.y - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) > 5) drag.moved = true;
      if (drag.moved) {
        cam.x = drag.camX - dx / cam.zoom;
        cam.y = drag.camY - dy / cam.zoom;
        target = { ...cam };
        follow = false;
        canvas.style.cursor = 'grabbing';
      }
      return;
    }
    if (e.pointerType === 'mouse') {
      const hit = hitTest(p.x, p.y);
      hovered = hit?.id ?? null;
      canvas.style.cursor = hit ? 'pointer' : 'grab';
      if (hit) {
        tooltip.textContent = hit.kind === 'body' ? `${hit.name} — click to play` : hit.kind === 'host' ? `${hit.name} (${hit.sub})` : 'Back to the Solar System';
        tooltip.style.transform = `translate(${p.x + 14}px, ${p.y + 14}px)`;
        tooltip.classList.add('show');
      } else {
        tooltip.classList.remove('show');
      }
    }
  });
  const endPointer = (e: PointerEvent) => {
    const p = localPos(e);
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (drag && pointers.size === 0) {
      if (!drag.moved) activate(hitTest(p.x, p.y));
      drag = null;
      canvas.style.cursor = 'grab';
    }
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', (e) => {
    pointers.delete(e.pointerId);
    drag = null;
    pinch = null;
  });
  canvas.addEventListener('pointerleave', () => {
    hovered = null;
    tooltip.classList.remove('show');
  });
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const p = localPos(e);
      zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0015));
    },
    { passive: false },
  );

  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'Escape' && selected && !document.querySelector('.modal-backdrop')) select(null, false);
  };
  window.addEventListener('keydown', onKey);

  // ── Sizing ──
  function resize() {
    const r = wrap.getBoundingClientRect();
    w = Math.max(1, r.width);
    h = Math.max(1, r.height);
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    sizePortrait();
    if (needsFit) {
      needsFit = false;
      target = fitTarget(view);
      cam = { ...target, zoom: target.zoom * 0.6 };
    }
  }
  const ro = new ResizeObserver(resize);
  ro.observe(wrap);
  resize();
  setView(view, false);
  if (selected) select(selected, false);

  // ── Loop ──
  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    t += dt;
    memory.time = t;
    placed = placeAll(view, t);

    if (follow && selected) {
      const pos = anchorPos(selected, t);
      const off = panelOffset();
      target.x = pos.x + off.x / target.zoom;
      target.y = pos.y + off.y / target.zoom;
    }
    const k = 1 - Math.pow(0.002, dt);
    cam.x += (target.x - cam.x) * k;
    cam.y += (target.y - cam.y) * k;
    cam.zoom += (target.zoom - cam.zoom) * k;
    memory.cam = { ...cam };

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scene.draw(ctx, w, h, cam, view, t, placed, selected, hovered);

    if (portrait && selected) {
      const body = getBody(selected);
      const pctx = portrait.getContext('2d');
      if (body && pctx) {
        const size = 112;
        pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        pctx.clearRect(0, 0, size, size);
        const v = body.visual;
        const r = size * (v.rings ? 0.22 : v.glow ? 0.27 : 0.33) / Math.max(1, v.stretch ?? 1);
        drawCharacter(pctx, v, size / 2, size / 2, r, {
          mouth: Math.max(0, Math.sin(t * 4)) * 0.9,
          lookX: Math.sin(t * 0.7) * 0.5,
          lookY: 0.2,
          t,
        });
      }
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  // ── Help ──
  function openHelp() {
    showHelp(wrap, () => markHelpSeen());
  }
  if (!hasSeenHelp() && !memory.selected) {
    // Gentle nudge for first-time visitors.
    hint.classList.add('pulse');
  }

  return {
    destroy() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('keydown', onKey);
      root.replaceChildren();
    },
  };
}
