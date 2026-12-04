import { HERO_STATS } from '../../shared/content';
import { BUILD_SLOTS, MAP_HEIGHT, MAP_WIDTH, TILE_SIZE_PX } from '../../shared/content/map';
import type { SimConfig } from '../../shared/sim';
import { CASTLE_MAX_HP, TICKS_PER_SECOND, WAVE_COUNT } from '../../shared/types';
import type { Command, SlotIndex } from '../../shared/types';
import { heroName, promoteCost, sellRefund } from './heroOptions';
import type { SiegeSession } from './session';

const boardWidth = MAP_WIDTH * TILE_SIZE_PX;
const boardHeight = MAP_HEIGHT * TILE_SIZE_PX;
const damageIcons = { physical: '⚔', magic: '✦', support: '✚' };

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K, className: string, text = '',
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function button(text: string, action: () => void, className = ''): HTMLButtonElement {
  const node = element('button', className, text);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

export function mountHud(root: HTMLElement, run: SiegeSession, config: SimConfig) {
  const shell = element('section', 'siege');
  shell.setAttribute('aria-label', 'Siege');
  const stats = element('div', 'siege-stats');
  const gold = element('strong', '');
  const hp = element('strong', '');
  const wave = element('strong', '');
  const clock = element('strong', '');
  for (const [label, value] of [['Gold', gold], ['Castle HP', hp], ['Wave', wave], ['Phase', clock]] as const) {
    const cell = element('div', 'siege-stat', label);
    cell.append(value);
    stats.append(cell);
  }

  const board = element('div', 'siege-board');
  const canvas = element('div', 'siege-canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const slotLayer = element('div', 'siege-slots');
  const backdrop = element('div', 'siege-radial-backdrop');
  const radial = element('div', 'siege-radial');
  radial.setAttribute('role', 'group');
  const error = element('output', 'siege-error');
  const actions = element('div', 'siege-actions');
  const start = button('⚑ Start wave', () => dispatch({ type: 'startWave' }), 'siege-start');
  const speed = button('1×', () => {
    run.speed = run.speed === 1 ? 2 : 1;
    render();
  });
  const pause = button('Ⅱ Pause', () => {
    run.paused = !run.paused;
    render();
  });
  speed.setAttribute('aria-pressed', 'false');

  const slots = BUILD_SLOTS.map((tile, slot) => {
    const control = button(String(slot + 1), () => openMenu(slot), 'siege-slot');
    const offset = slot % 2 === 0 ? -6 : 6;
    control.style.left = `calc(${((tile.x + 0.5) / MAP_WIDTH) * 100}% + ${offset}px)`;
    control.style.top = `${((tile.y + 0.5) / MAP_HEIGHT) * 100}%`;
    control.setAttribute('aria-expanded', 'false');
    slotLayer.append(control);
    return control;
  });

  let selected: SlotIndex | undefined;
  const close = button('×', () => closeMenu(true), 'siege-radial-close');
  close.setAttribute('aria-label', 'Close slot actions');
  let options: { control: HTMLButtonElement; cost: number }[] = [];

  function addOption(position: string, label: string, cmd: Command, cost: number, detail: string, ariaLabel = `${label}, ${detail}`) {
    const control = button(label, () => dispatch(cmd), `siege-radial-option siege-radial-${position}`);
    control.setAttribute('aria-label', ariaLabel);
    control.append(element('span', '', detail));
    radial.append(control);
    options.push({ control, cost });
  }

  function openMenu(slot: SlotIndex): void {
    const tile = BUILD_SLOTS[slot];
    if (!tile || run.current.phase === 'victory' || run.current.phase === 'defeat') return;
    selected = slot;
    error.textContent = '';
    const hero = run.current.heroes[slot];
    options = [];
    radial.replaceChildren(close);
    radial.style.left = `clamp(131px, ${((tile.x + 0.5) / MAP_WIDTH) * 100}%, calc(100% - 131px))`;
    radial.style.top = `clamp(86px, ${((tile.y + 0.5) / MAP_HEIGHT) * 100}%, calc(100% - 86px))`;
    radial.setAttribute('aria-label', hero ? heroName(hero) : `Build on slot ${slot + 1}`);
    if (hero) {
      const cost = promoteCost(hero);
      if (cost !== undefined) {
        addOption('west', '↑ Promote', { type: 'promote', slot }, cost, `−${cost} gold`);
      }
      addOption('east', '− Sell', { type: 'sell', slot }, 0, `+${sellRefund(hero)} gold`);
    } else {
      const positions = ['north', 'east', 'south', 'west'];
      config.heroes.forEach((id, index) => {
        const { name, base, cost } = HERO_STATS[id];
        const air = base.targetsAir ? ' · ↑ Air' : '';
        addOption(
          positions[index] ?? 'north',
          name,
          { type: 'build', slot, hero: id },
          cost,
          `${damageIcons[base.damageType]} ${cost}g${air}`,
          `${name}, ${cost} gold, ${base.damageType}${base.targetsAir ? ', targets air' : ''}`,
        );
      });
    }
    radial.inert = false;
    board.classList.add('siege-menu-open');
    render();
    close.focus({ preventScroll: true });
  }

  function closeMenu(returnFocus = false): void {
    const prior = selected;
    selected = undefined;
    radial.inert = true;
    board.classList.remove('siege-menu-open');
    if (prior === undefined) return;
    slots[prior]?.setAttribute('aria-expanded', 'false');
    if (returnFocus) slots[prior]?.focus({ preventScroll: true });
  }

  function dispatch(cmd: Command): void {
    const result = run.apply(cmd);
    error.textContent = result.ok ? '' : result.reason;
    if (result.ok && cmd.type !== 'startWave') closeMenu(true);
    render();
  }

  function render(): void {
    const state = run.current;
    const building = state.phase === 'build';
    const clockText = state.waitingForFirstBuild ? 'Build first'
      : building ? `Build ${Math.ceil(state.buildTicksLeft / TICKS_PER_SECOND)}s` : 'Siege';
    const readings = [
      [gold, String(state.gold)], [hp, `${state.castleHp}/${CASTLE_MAX_HP}`],
      [wave, `${state.waveIndex}/${WAVE_COUNT}`], [clock, clockText],
      [speed, `${run.speed}×`], [pause, run.paused ? '↻ Resume' : 'Ⅱ Pause'],
    ] as const;
    for (const [node, text] of readings) {
      if (node.textContent !== text) node.textContent = text;
    }
    speed.setAttribute('aria-label', `Speed ${run.speed}×`);
    speed.setAttribute('aria-pressed', String(run.speed === 2));
    start.disabled = !building || run.paused || state.waitingForFirstBuild;
    slots.forEach((control, slot) => {
      const hero = state.heroes[slot];
      control.dataset.occupied = String(Boolean(hero));
      control.setAttribute('aria-label', `Slot ${slot + 1}, ${hero ? heroName(hero) : 'empty'}`);
      control.setAttribute('aria-expanded', String(selected === slot));
    });
    for (const { control, cost } of options) {
      control.disabled = run.paused || state.gold < cost;
    }
  }

  backdrop.addEventListener('click', () => closeMenu(true));
  shell.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && selected !== undefined) closeMenu(true);
  });
  closeMenu();
  actions.append(start, speed, pause);
  board.append(canvas, slotLayer, backdrop, radial, error);
  shell.append(stats, board, actions);
  root.append(shell);

  function resize(): void {
    const availableHeight = window.innerHeight - Math.max(0, root.getBoundingClientRect().top) - 128;
    const scale = Math.max(2, Math.floor(Math.min(root.clientWidth / boardWidth, availableHeight / boardHeight)));
    shell.style.setProperty('--siege-width', `${boardWidth * scale}px`);
    shell.style.setProperty('--siege-height', `${boardHeight * scale}px`);
  }

  const observer = new ResizeObserver(resize);
  observer.observe(root);
  window.addEventListener('resize', resize);
  resize();
  render();

  return {
    canvas,
    render,
    destroy() {
      observer.disconnect();
      window.removeEventListener('resize', resize);
      shell.remove();
    },
  };
}
