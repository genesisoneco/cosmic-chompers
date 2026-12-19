import { CATEGORY_LABEL, type Body } from '../data/bodies';
import { THEMES } from '../game/board';
import { getBest } from '../lib/storage';
import { el } from '../ui/dom';

const ACTIVE_LABEL: Record<string, string> = {
  flare: 'Flare',
  dash: 'Dash',
  cloak: 'Cloak',
  freeze: 'Freeze',
  boost: 'Boost',
  scatter: 'Panic',
};

function perkChips(b: Body): string[] {
  const a = b.ability;
  const chips: string[] = [];
  if (a.speed !== 1) chips.push(`Speed ${Math.round(a.speed * 100)}%`);
  if (a.magnet) chips.push(`Magnet ${a.magnet} tiles`);
  if (a.shields) chips.push(`${a.shields} shield / level`);
  if (a.extraLives) chips.push(`+${a.extraLives} life`);
  if (a.powerMult) chips.push(`Cores last ${Math.round(a.powerMult * 100)}%`);
  if (a.scoreMult) chips.push(`Points ×${a.scoreMult}`);
  if (a.active) chips.push(`${ACTIVE_LABEL[a.active.kind]} · ${a.active.cooldown}s recharge`);
  return chips;
}

/** Builds the facts card for a body. The portrait canvas is animated by the hub. */
export function buildInfoPanel(b: Body, onClose: () => void): { node: HTMLElement; portrait: HTMLCanvasElement } {
  const portrait = el('canvas', { class: 'info-portrait', 'aria-hidden': 'true' });
  const best = getBest(b.id);
  const node = el('div', { class: 'info-inner' }, [
    el('button', { class: 'icon-btn close', type: 'button', 'aria-label': 'Close', onclick: onClose }, ['×']),
    el('div', { class: 'info-head' }, [
      portrait,
      el('div', {}, [
        el('span', { class: `badge badge-${b.category}` }, [CATEGORY_LABEL[b.category]]),
        el('h2', {}, [b.name]),
        el('p', { class: 'muted small' }, ['Maze: ', THEMES[b.theme].name]),
      ]),
    ]),
    el('p', { class: 'blurb' }, [b.blurb]),
    el(
      'dl',
      { class: 'facts' },
      b.facts.flatMap((f) => [el('dt', {}, [f.label]), el('dd', {}, [f.value])]),
    ),
    el('div', { class: 'fun-fact' }, [el('b', {}, ['Did you know? ']), b.funFact]),
    el('div', { class: 'ability-card' }, [
      el('div', { class: 'ability-title' }, [
        el('b', {}, [b.ability.name]),
        el('span', { class: 'tag' }, [b.ability.active ? 'Ability · Space' : 'Passive']),
      ]),
      el('p', {}, [b.ability.description]),
      el('div', { class: 'chips' }, perkChips(b).map((c) => el('span', { class: 'chip' }, [c]))),
    ]),
    el('div', { class: 'play-row' }, [
      el('a', { class: 'btn primary big', href: `#/play/${b.id}` }, [`Play as ${b.name}`]),
      el('span', { class: 'muted small' }, [best > 0 ? `Your best: ${best.toLocaleString()}` : 'Not played yet']),
    ]),
  ]);
  return { node, portrait };
}
