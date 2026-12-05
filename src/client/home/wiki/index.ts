import { isBoss } from '../../../shared/content';
import { drawPixelGrid } from '../../game/art/atlas';
import { FUSED_HERO_ART, HERO_ART } from '../../game/art/heroes';
import { BOSS_ART, VILLAIN_ART } from '../../game/art/villains';
import { HERO_INFO } from '../../screens/heroInfo';
import { TRAIT_META } from '../../screens/raid/portraits';
import { h, svgNode } from '../../ui/dom';
import { renderIcon } from '../../ui/icons';
import '../../ui/tokens.css';
import { wikiEntries, type WikiEntry } from './entries';
import './wiki.css';

export type WikiScreenOptions = { onBack: () => void };

let screenCount = 0;

function portrait(entry: WikiEntry, size: 32 | 96): Element | null {
  if (entry.kind === 'trait') {
    return svgNode(renderIcon(TRAIT_META[entry.id].icon, { size }));
  }

  const grid = entry.kind === 'hero'
    ? HERO_ART[entry.id].frames[0]
    : entry.kind === 'fusion'
      ? FUSED_HERO_ART[entry.id][0]
      : isBoss(entry.id) ? BOSS_ART[entry.id][0] : VILLAIN_ART[entry.id][0];
  const canvas = h('canvas', { ariaHidden: true });
  canvas.width = grid[0]?.length ?? grid.length;
  canvas.height = grid.length;
  canvas.style.width = `${size}px`;
  canvas.style.height = `${size}px`;
  const context = canvas.getContext('2d');
  if (context) drawPixelGrid(context, grid, 0, 0);
  return canvas;
}

function renderDetails(entry: WikiEntry): Node[] {
  const stats = entry.stats.map(({ label, value, icon }) =>
    h('div', {
      className: label === 'Special' || label === 'Effect' ? 'lc-wiki__stat--wide' : '',
    }, [
      h('dt', null, [icon ? svgNode(renderIcon(icon, { size: 12 })) : null, label]),
      h('dd', null, value),
    ]),
  );

  if (entry.kind === 'fusion') {
    const [first, second] = entry.recipe;
    stats.push(h('div', { className: 'lc-wiki__stat--wide' }, [
      h('dt', null, 'Recipe'),
      h('dd', null, `${HERO_INFO[first].name} + ${HERO_INFO[second].name} (promoted, adjacent)`),
    ]));
  }

  return [
    h('div', { className: 'lc-wiki__stage', ariaHidden: true }, portrait(entry, 96)),
    h('h2', null, entry.name),
    h('span', { className: 'lc-wiki__role' }, entry.role),
    h('p', { className: 'lc-wiki__description' }, entry.description),
    h('dl', { className: 'lc-wiki__stats' }, stats),
  ];
}

function createRoster(entries: readonly WikiEntry[], fusions: readonly WikiEntry[]) {
  const detail = h('div', { className: 'lc-wiki__detail', ariaLive: 'polite' });
  let selected: HTMLButtonElement | undefined;

  function select(entry: WikiEntry, tile: HTMLButtonElement) {
    if (selected === tile) return;
    selected?.setAttribute('aria-pressed', 'false');
    tile.setAttribute('aria-pressed', 'true');
    selected = tile;
    detail.replaceChildren(...renderDetails(entry));
  }

  function grid(items: readonly WikiEntry[], label: string) {
    return h('div', { className: 'lc-wiki__grid', role: 'group', ariaLabel: label }, items.map((entry) => {
      const tile = h('button', {
        className: 'lc-wiki__tile',
        type: 'button',
        ariaLabel: entry.name,
        ariaPressed: false,
        title: entry.name,
        onClick: () => select(entry, tile),
      }, portrait(entry, 32));
      if (!selected) select(entry, tile);
      return tile;
    }));
  }

  return [
    detail,
    grid(entries, 'Portraits'),
    ...(fusions.length ? [h('h3', null, 'Fusions'), grid(fusions, 'Fusion portraits')] : []),
  ];
}

export const createWikiScreen = (options: WikiScreenOptions): HTMLElement => {
  const screenId = `lc-wiki-${++screenCount}`;
  const categories = [
    { name: 'Heroes', entries: wikiEntries.heroes, fusions: wikiEntries.fusions },
    { name: 'Villains', entries: wikiEntries.villains, fusions: [] },
    { name: 'Traits', entries: wikiEntries.traits, fusions: [] },
  ];
  const panels = categories.map(({ entries, fusions }, index) =>
    h('div', {
      id: `${screenId}-panel-${index}`,
      role: 'tabpanel',
      tabIndex: 0,
      attrs: { 'aria-labelledby': `${screenId}-tab-${index}`, hidden: index !== 0 },
    }, createRoster(entries, fusions)),
  );

  const tabs = categories.map(({ name }, index) =>
    h('button', {
      id: `${screenId}-tab-${index}`,
      type: 'button',
      role: 'tab',
      ariaSelected: index === 0,
      tabIndex: index === 0 ? 0 : -1,
      attrs: { 'aria-controls': panels[index]?.id },
      onClick: () => {
        tabs.forEach((tab, tabIndex) => {
          const active = tabIndex === index;
          tab.setAttribute('aria-selected', String(active));
          tab.tabIndex = active ? 0 : -1;
        });
        panels.forEach((panel, panelIndex) => { panel.hidden = panelIndex !== index; });
      },
      onKeyDown: (event) => {
        const last = categories.length - 1;
        let next: number;
        switch (event.key) {
          case 'ArrowLeft':
            next = index === 0 ? last : index - 1;
            break;
          case 'ArrowRight':
            next = index === last ? 0 : index + 1;
            break;
          case 'Home':
            next = 0;
            break;
          case 'End':
            next = last;
            break;
          default:
            return;
        }
        event.preventDefault();
        tabs[next]?.focus();
        tabs[next]?.click();
      },
    }, name),
  );

  return h('section', { className: 'lc-wiki', attrs: { 'aria-labelledby': `${screenId}-title` } }, [
    h('header', { className: 'lc-wiki__header' }, [
      h('button', {
        className: 'lc-wiki__back',
        type: 'button',
        ariaLabel: 'Back',
        onClick: options.onBack,
      }, h('span', { ariaHidden: true })),
      h('h1', { id: `${screenId}-title` }, 'Codex'),
    ]),
    h('div', { className: 'lc-wiki__tabs', role: 'tablist', ariaLabel: 'Codex categories' }, tabs),
    panels,
  ]);
};
