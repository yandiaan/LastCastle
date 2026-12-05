import { FUSION_FEE, HERO_STATS } from '../../shared/content';
import { BUILD_SLOTS, MAP_HEIGHT, MAP_WIDTH, SLOT_ADJACENCY, TILE_SIZE_PX } from '../../shared/content/map';
import type { SimConfig } from '../../shared/sim';
import { getFusablePartners, getFusionResult } from '../../shared/sim/fusion';
import { CASTLE_MAX_HP, TICKS_PER_SECOND, WAVE_COUNT } from '../../shared/types';
import type { Command, SlotIndex } from '../../shared/types';
import { playSfx } from '../audio/sfx';
import { crown, motionOff } from '../ui/icons';
import { PALETTE } from '../ui/palette';
import { heroName, promoteCost, sellRefund } from './heroOptions';
import type { FeedbackSignal } from './feedback';
import { createFlameIconSvg, createSiegeJuice, normalizeStreak } from './juice';
import type { SiegeSummary } from './juice';
import type { SiegeSession } from './session';

const boardWidth = MAP_WIDTH * TILE_SIZE_PX;
const boardHeight = MAP_HEIGHT * TILE_SIZE_PX;
const damageIcons = { physical: '⚔', magic: '✦', support: '✚' };
const WARLORD_BANNER_MS = 3500;

type MotionControl = {
  readonly reducedMotion: boolean;
  setReducedMotion: (next: boolean) => void;
};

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

const tutorialPointer = `
  <svg viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true">
    <path d="M4 0h4v5h4v3h-2v2H8v2H4v-2H2V8H0V5h4z" fill="${PALETTE.void}"/>
    <path d="M5 1h2v5h4v1H9v2H7v2H5V9H3V7H1V6h4z" fill="${PALETTE.torchBright}"/>
  </svg>`;

export function mountHud(
  root: HTMLElement,
  run: SiegeSession,
  config: SimConfig,
  motion: MotionControl,
  streak?: number,
) {
  const shell = element('section', 'siege');
  shell.setAttribute('aria-label', 'Siege');
  const stats = element('div', 'siege-stats');
  const gold = element('strong', '');
  const hp = element('strong', '');
  const wave = element('strong', '');
  const clock = element('strong', '');
  const goldCell = element('div', 'siege-stat', 'Gold');
  goldCell.append(gold);
  const hpCell = element('div', 'siege-stat', 'Castle HP');
  hpCell.append(hp);
  const waveCell = element('div', 'siege-stat', 'Wave');
  waveCell.append(wave);
  const clockCell = element('div', 'siege-stat', 'Phase');
  clockCell.append(clock);
  stats.append(goldCell, hpCell, waveCell, clockCell);

  const activeStreak = normalizeStreak(streak);
  if (activeStreak !== undefined) {
    stats.classList.add('siege-stats--with-streak');
    const streakCell = element('div', 'siege-stat siege-stat--streak', 'Streak');
    streakCell.setAttribute('aria-label', `Streak ${activeStreak}`);
    const streakValue = element('strong', 'siege-streak-value');
    const flame = element('span', 'siege-streak-flame');
    flame.innerHTML = createFlameIconSvg(12);
    streakValue.append(flame, element('span', '', String(activeStreak)));
    streakCell.append(streakValue);
    stats.append(streakCell);
  }

  const board = element('div', 'siege-board');
  const canvas = element('div', 'siege-canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const slotLayer = element('div', 'siege-slots');
  const backdrop = element('div', 'siege-radial-backdrop');
  const radial = element('div', 'siege-radial');
  radial.setAttribute('role', 'group');
  const error = element('output', 'siege-error');

  const tutorialHint = config.isTutorial ? element('div', 'siege-tutorial-hint') : null;
  const tutorialHand = config.isTutorial ? element('div', 'siege-tutorial-hand') : null;
  if (tutorialHint) {
    tutorialHint.hidden = true;
    tutorialHint.setAttribute('role', 'status');
  }
  if (tutorialHand) {
    tutorialHand.hidden = true;
    tutorialHand.setAttribute('aria-hidden', 'true');
    tutorialHand.innerHTML = tutorialPointer;
  }

  const warlordBanner = config.warlord ? element('div', 'siege-warlord-banner') : null;
  if (warlordBanner && config.warlord) {
    warlordBanner.hidden = true;
    warlordBanner.setAttribute('role', 'status');
    const titleRow = element('div', 'siege-warlord-banner__title');
    const iconHolder = element('span', 'siege-warlord-banner__icon');
    iconHolder.innerHTML = crown({ size: 16 });
    titleRow.append(iconHolder, element('span', '', `Wave ${WAVE_COUNT} · Warlord raid`));
    const sub = element('div', 'siege-warlord-banner__sub', `u/${config.warlord.username} leads the horde`);
    warlordBanner.append(titleRow, sub);
  }

  const actions = element('div', 'siege-actions');
  const start = button('⚑ Start wave', () => dispatch({ type: 'startWave' }), 'siege-start');
  const speed = button('1×', () => {
    playSfx('click');
    run.speed = run.speed === 1 ? 2 : 1;
    render();
  });
  const motionToggle = button('', () => {
    playSfx('click');
    motion.setReducedMotion(!motion.reducedMotion);
    render();
  }, 'siege-motion');
  motionToggle.innerHTML = motionOff({ size: 16 });
  motionToggle.setAttribute('aria-label', 'Reduced motion');
  motionToggle.title = 'Reduced motion';
  const pause = button('Ⅱ Pause', () => {
    playSfx('click');
    run.paused = !run.paused;
    render();
  });
  speed.setAttribute('aria-pressed', 'false');

  const slots = BUILD_SLOTS.map((tile, slot) => {
    const control = button(String(slot + 1), () => {
      if (fusionSlot === undefined) openMenu(slot);
      else if (!run.paused && getFusablePartners(run.current, fusionSlot).includes(slot)) {
        dispatch({ type: 'fuse', slot: fusionSlot, with: slot });
      }
    }, 'siege-slot');
    const offset = slot % 2 === 0 ? -6 : 6;
    control.style.left = `calc(${((tile.x + 0.5) / MAP_WIDTH) * 100}% + ${offset}px)`;
    control.style.top = `${((tile.y + 0.5) / MAP_HEIGHT) * 100}%`;
    control.setAttribute('aria-expanded', 'false');
    slotLayer.append(control);
    return control;
  });

  let selected: SlotIndex | undefined;
  let fusionSlot: SlotIndex | undefined;
  let fusionTimer: number | undefined;
  const fusionHint = element('output', 'siege-tutorial-hint');
  fusionHint.hidden = true;
  const cancelFuse = button('Cancel', () => endFusion(true));
  cancelFuse.hidden = true;
  let tutorialTarget: HTMLButtonElement | undefined;
  let promoteTipDone = false;
  let viewedPromoteMenu = false;
  let warlordBannerShown = false;
  let warlordBannerTimer: number | undefined;

  const close = button('×', () => closeMenu(true), 'siege-radial-close');
  close.setAttribute('aria-label', 'Close slot actions');
  let options: { control: HTMLButtonElement; cost: number }[] = [];
  let promoteControl: HTMLButtonElement | undefined;
  let fuseControl: HTMLButtonElement | undefined;

  function addOption(position: string, label: string, cmd: Command, cost: number, detail: string, ariaLabel = `${label}, ${detail}`) {
    const control = button(label, () => dispatch(cmd), `siege-radial-option siege-radial-${position}`);
    control.setAttribute('aria-label', ariaLabel);
    control.append(element('span', '', detail));
    radial.append(control);
    options.push({ control, cost });
    return control;
  }

  function openMenu(slot: SlotIndex): void {
    const tile = BUILD_SLOTS[slot];
    if (!tile || run.current.phase === 'victory' || run.current.phase === 'defeat') return;
    playSfx('click');
    selected = slot;
    error.textContent = '';
    const hero = run.current.heroes[slot];
    options = [];
    promoteControl = undefined;
    fuseControl = undefined;
    radial.replaceChildren(close);
    radial.style.left = `clamp(131px, ${((tile.x + 0.5) / MAP_WIDTH) * 100}%, calc(100% - 131px))`;
    radial.style.top = `clamp(86px, ${((tile.y + 0.5) / MAP_HEIGHT) * 100}%, calc(100% - 86px))`;
    radial.setAttribute('aria-label', hero ? heroName(hero) : `Build on slot ${slot + 1}`);
    if (hero) {
      const cost = promoteCost(hero);
      if (cost !== undefined) {
        promoteControl = addOption('west', '↑ Promote', { type: 'promote', slot }, cost, `−${cost} gold`);
      }
      addOption('east', '− Sell', { type: 'sell', slot }, 0, `+${sellRefund(hero)} gold`);
      if (SLOT_ADJACENCY[slot]?.some((partner) => getFusionResult(run.current.heroes, slot, partner))) {
        fuseControl = button('Fuse', () => {
          closeMenu();
          fusionSlot = slot;
          render();
          slots[getFusablePartners(run.current, slot)[0] ?? slot]?.focus({ preventScroll: true });
        }, 'siege-radial-option siege-radial-south');
        fuseControl.append(element('span', '', `${FUSION_FEE} gold`));
        radial.append(fuseControl);
      }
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
    if (viewedPromoteMenu) promoteTipDone = true;
    if (prior === undefined) return;
    slots[prior]?.setAttribute('aria-expanded', 'false');
    if (returnFocus) slots[prior]?.focus({ preventScroll: true });
    render();
  }

  function dispatch(cmd: Command): void {
    const result = run.apply(cmd);
    error.textContent = result.ok ? '' : result.reason;
    if (!result.ok) {
      playSfx('error');
    } else if (cmd.type === 'promote') {
      promoteTipDone = true;
    } else if (cmd.type === 'fuse') {
      endFusion(true);
      const fused = run.current.heroes[cmd.slot];
      if (fused) {
        error.textContent = `${heroName(fused)} fused`;
        window.clearTimeout(fusionTimer);
        fusionTimer = window.setTimeout(() => {
          if (error.textContent === `${heroName(fused)} fused`) error.textContent = '';
        }, 1600);
      }
    }
    if (result.ok && cmd.type !== 'startWave' && selected !== undefined) closeMenu(true);
    else render();
  }

  function endFusion(returnFocus = false): void {
    const prior = fusionSlot;
    fusionSlot = undefined;
    render();
    if (returnFocus && prior !== undefined) slots[prior]?.focus({ preventScroll: true });
  }

  function updateTutorialUi(): void {
    if (!tutorialHint || !tutorialHand) return;
    const state = run.current;
    const playing = !run.paused && state.phase !== 'victory' && state.phase !== 'defeat';
    let target: HTMLButtonElement | undefined;
    let hintText = '';

    if (playing && state.waitingForFirstBuild) {
      if (selected === undefined) {
        const firstEmpty = state.heroes.indexOf(null);
        target = slots[firstEmpty];
        if (target) hintText = `Tap slot ${firstEmpty + 1} to place a hero`;
      } else {
        hintText = 'Choose a hero to place';
      }
    } else if (playing && !promoteTipDone) {
      if (selected === undefined) {
        const promotableSlot = state.heroes.findIndex((hero) => {
          const cost = hero && promoteCost(hero);
          return typeof cost === 'number' && state.gold >= cost;
        });
        target = slots[promotableSlot];
        if (target) hintText = 'Tap your hero, then Promote';
      } else if (promoteControl && !promoteControl.disabled) {
        viewedPromoteMenu = true;
        hintText = 'Tap Promote to upgrade your hero';
      }
    }

    if (target !== tutorialTarget) {
      tutorialTarget?.removeAttribute('data-tutorial-target');
      tutorialTarget = target;
      if (target) {
        target.dataset.tutorialTarget = 'true';
        tutorialHand.style.left = target.style.left;
        tutorialHand.style.top = target.style.top;
      }
      tutorialHand.hidden = target === undefined;
    }
    if (tutorialHint.textContent !== hintText) tutorialHint.textContent = hintText;
    tutorialHint.hidden = hintText === '';
  }

  function updateWarlordBanner(): void {
    if (!warlordBanner) return;
    const state = run.current;
    if (!warlordBannerShown && state.waveIndex === WAVE_COUNT && state.phase === 'wave') {
      warlordBannerShown = true;
      warlordBanner.hidden = false;
      warlordBannerTimer = window.setTimeout(() => {
        warlordBanner.hidden = true;
        warlordBannerTimer = undefined;
        syncJuiceLayout();
      }, WARLORD_BANNER_MS);
    }
    const offsetBelowTutorial = Boolean(tutorialHint && !tutorialHint.hidden);
    warlordBanner.classList.toggle('siege-warlord-banner--offset', offsetBelowTutorial);
  }

  function syncJuiceLayout(): void {
    const offsetBelowTutorial = Boolean(tutorialHint && !tutorialHint.hidden);
    const offsetBelowWarlord = Boolean(warlordBanner && !warlordBanner.hidden);
    juice.syncLayout(offsetBelowTutorial, offsetBelowWarlord);
  }

  function render(): void {
    const state = run.current;
    const building = state.phase === 'build';
    const clockText = state.waitingForFirstBuild ? 'Build first'
      : building ? `Build ${Math.ceil(state.buildTicksLeft / TICKS_PER_SECOND)}s` : 'Siege';
    const readings = [
      [gold, String(state.gold)], [hp, `${state.castleHp}/${CASTLE_MAX_HP}`],
      [wave, `${state.waveIndex}/${WAVE_COUNT}`], [clock, clockText],
      [speed, `${run.speed}×`], [pause, run.paused ? '▶ Play' : 'Ⅱ Pause'],
    ] as const;
    for (const [node, text] of readings) {
      if (node.textContent !== text) node.textContent = text;
    }
    speed.setAttribute('aria-label', `Speed ${run.speed}×`);
    speed.setAttribute('aria-pressed', String(run.speed === 2));
    pause.setAttribute('aria-label', run.paused ? 'Resume siege' : 'Pause siege');
    pause.setAttribute('aria-pressed', String(run.paused));
    shell.dataset.reducedMotion = String(motion.reducedMotion);
    motionToggle.setAttribute('aria-pressed', String(motion.reducedMotion));

    start.disabled = !building || run.paused || state.waitingForFirstBuild;
    const targets = fusionSlot === undefined ? [] : getFusablePartners(state, fusionSlot);
    fusionHint.hidden = fusionSlot === undefined;
    const instruction = run.paused ? 'Resume to fuse' : 'Tap a glowing partner to fuse';
    if (fusionHint.textContent !== instruction) fusionHint.textContent = instruction;
    cancelFuse.hidden = fusionSlot === undefined;
    start.hidden = fusionSlot !== undefined;
    slots.forEach((control, slot) => {
      const hero = state.heroes[slot];
      control.dataset.occupied = String(Boolean(hero));
      const target = targets.includes(slot);
      const fusable = !run.paused && (fusionSlot === undefined
        ? getFusablePartners(state, slot).length > 0
        : target);
      control.classList.toggle('siege-slot-fusable', fusable);
      control.disabled = fusionSlot !== undefined && (!target || run.paused);
      const name = hero ? heroName(hero) : 'empty';
      control.setAttribute('aria-label', target
        ? `Fuse with ${name}, slot ${slot + 1}, ${FUSION_FEE} gold`
        : `Slot ${slot + 1}, ${name}${fusable ? ', fusion available' : ''}`);
      control.setAttribute('aria-expanded', String(selected === slot));
    });
    for (const { control, cost } of options) {
      control.disabled = run.paused || state.gold < cost;
    }
    if (fuseControl && selected !== undefined) {
      fuseControl.disabled = run.paused || getFusablePartners(state, selected).length === 0;
      const detail = fuseControl.lastElementChild;
      if (detail) detail.textContent = state.gold < FUSION_FEE ? `Needs ${FUSION_FEE} gold` : `${FUSION_FEE} gold`;
    }

    updateTutorialUi();
    updateWarlordBanner();
    syncJuiceLayout();
  }

  backdrop.addEventListener('click', () => closeMenu(true));
  shell.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (fusionSlot !== undefined) endFusion(true);
    else if (selected !== undefined) closeMenu(true);
  });
  closeMenu();
  actions.append(start, cancelFuse, speed, motionToggle, pause);
  board.append(canvas, slotLayer);
  if (tutorialHand) board.append(tutorialHand);
  if (tutorialHint) board.append(tutorialHint);
  if (warlordBanner) board.append(warlordBanner);
  board.append(backdrop, radial, error, fusionHint);
  shell.append(stats, board, actions);
  const juice = createSiegeJuice({
    shell,
    board,
    hpStatCell: hpCell,
    isReducedMotion: () => motion.reducedMotion,
  });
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
    applyFeedback(signals: readonly FeedbackSignal[]) {
      juice.applySignals(signals);
      syncJuiceLayout();
    },
    showSummary(summary: SiegeSummary, onDone: () => void) {
      closeMenu(false);
      endFusion(false);
      stats.inert = true;
      board.inert = true;
      actions.inert = true;
      juice.showSummary(summary, onDone);
    },
    destroy() {
      window.clearTimeout(fusionTimer);
      if (warlordBannerTimer !== undefined) {
        window.clearTimeout(warlordBannerTimer);
      }
      juice.destroy();
      observer.disconnect();
      window.removeEventListener('resize', resize);
      shell.remove();
    },
  };
}
