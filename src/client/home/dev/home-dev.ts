// Dev preview harness for the 8-bit Home Hub (uses FIXTURE_TODAY + state toggles).
import type { TodayResponse } from '../../../shared/types';
import { FIXTURE_TODAY } from '../../fixtures/today';
import { button, h, panel, toast } from '../../ui/dom';
import { applyReducedMotion } from '../../ui/preferences';
import { createHomeScreen, type HomeLevel } from '../index';
import { createWikiScreen } from '../wiki/index';

type PreviewState = {
  loggedOut: boolean;
  streak: 0 | 1 | 7;
  hasLevel: boolean;
  dayIndex: 1 | 13 | 25;
  hasRank: boolean;
  reducedMotion: boolean;
  panelOpen: boolean;
  hideControls: boolean;
};

function parseInitialState(): PreviewState {
  const params = new URLSearchParams(window.location.search);
  const streakRaw = Number(params.get('streak') ?? '7');
  const streak: 0 | 1 | 7 = streakRaw === 0 ? 0 : streakRaw === 1 ? 1 : 7;

  const dayRaw = Number(params.get('dayIndex') ?? '13');
  const dayIndex: 1 | 13 | 25 = dayRaw === 1 ? 1 : dayRaw === 25 ? 25 : 13;

  const isWide = window.innerWidth >= 740;
  return {
    loggedOut: params.get('loggedOut') === '1',
    streak,
    hasLevel: params.get('level') !== '0',
    dayIndex,
    hasRank: params.get('rank') !== '0',
    reducedMotion: params.get('reducedMotion') === '1',
    panelOpen: params.get('controls') === '1' ? true : params.get('controls') === '0' ? false : isWide,
    hideControls: params.get('controls') === '0',
  };
}

function buildPreviewToday(state: PreviewState): TodayResponse {
  const me: TodayResponse['me'] = {
    ...FIXTURE_TODAY.me,
    streak: state.streak,
    settings: {
      ...FIXTURE_TODAY.me.settings,
      reducedMotion: state.reducedMotion,
    },
  };

  if (state.loggedOut) {
    delete me.username;
    delete me.rank;
  } else {
    me.username = FIXTURE_TODAY.me.username ?? 'castle_keeper';
    if (state.hasRank) {
      me.rank = 4;
    } else {
      delete me.rank;
    }
  }

  return {
    ...FIXTURE_TODAY,
    dayIndex: state.dayIndex,
    me,
  };
}

const mount = document.getElementById('app');

if (mount) {
  const state = parseInitialState();
  let currentControls: HTMLElement | null = null;
  let currentToggle: HTMLElement | null = null;

  const renderPlaceholderView = (title: string, detail: string): void => {
    mount.replaceChildren(
      h('div', { className: 'lc-screen' }, [
        panel([h('p', { className: 'lc-line' }, detail)], { title, variant: 'raised' }),
        button('Back to Home', { variant: 'primary', fullWidth: true, onClick: renderHome }),
      ]),
    );
  };

  const renderHome = (): void => {
    applyReducedMotion(state.reducedMotion);
    const today = buildPreviewToday(state);
    const level: HomeLevel | undefined = state.hasLevel
      ? { level: 7, progressPct: 68 }
      : undefined;

    const screen = createHomeScreen({
      today,
      ...(level !== undefined ? { level } : {}),
      onStart: () => toast(`onStart() -> Day ${today.dayIndex}`, { variant: 'success' }),
      onLeaderboard: () => renderPlaceholderView('Leaderboard', 'Preview stub for Leaderboard route.'),
      onWiki: () => {
        mount.replaceChildren(createWikiScreen({ onBack: renderHome }));
      },
      onForgeRaid: () => renderPlaceholderView('Forge Raid', 'Preview stub for Forge Raid route.'),
      onSettings: () => {
        state.reducedMotion = !state.reducedMotion;
        toast(
          state.reducedMotion ? 'Reduced motion enabled' : 'Reduced motion disabled',
          { variant: 'info' },
        );
        renderAll();
      },
    });

    mount.replaceChildren(screen);
  };

  const renderControls = (): void => {
    currentControls?.remove();
    currentToggle?.remove();
    currentControls = null;
    currentToggle = null;

    if (state.hideControls) return;

    const toggleBtn = h(
      'button',
      {
        type: 'button',
        className: 'home-dev-toggle',
        ariaPressed: state.panelOpen,
        onClick: () => {
          state.panelOpen = !state.panelOpen;
          renderControls();
        },
      },
      state.panelOpen ? 'DEV X' : 'DEV',
    );
    document.body.appendChild(toggleBtn);
    currentToggle = toggleBtn;

    if (!state.panelOpen) return;

    const optBtn = (label: string, active: boolean, onClick: () => void): HTMLElement =>
      h(
        'button',
        {
          type: 'button',
          className: 'home-dev-btn',
          ariaPressed: active,
          onClick,
        },
        label,
      );

    const group = (label: string, buttons: HTMLElement[]): HTMLElement =>
      h('div', { className: 'home-dev-group' }, [
        h('span', { className: 'home-dev-group__label' }, label),
        h('div', { className: 'home-dev-btns' }, buttons),
      ]);

    const panelEl = h('aside', { className: 'home-dev-panel', ariaLabel: 'Preview controls' }, [
      h('div', { className: 'home-dev-panel__head' }, [
        h('h2', { className: 'home-dev-panel__title' }, 'Home Preview'),
      ]),
      group('Account', [
        optBtn('Logged in', !state.loggedOut, () => {
          state.loggedOut = false;
          renderAll();
        }),
        optBtn('Logged out', state.loggedOut, () => {
          state.loggedOut = true;
          renderAll();
        }),
      ]),
      group('Streak', [
        optBtn('0', state.streak === 0, () => {
          state.streak = 0;
          renderAll();
        }),
        optBtn('1', state.streak === 1, () => {
          state.streak = 1;
          renderAll();
        }),
        optBtn('7', state.streak === 7, () => {
          state.streak = 7;
          renderAll();
        }),
      ]),
      group('Level Badge', [
        optBtn('Present', state.hasLevel, () => {
          state.hasLevel = true;
          renderAll();
        }),
        optBtn('Absent', !state.hasLevel, () => {
          state.hasLevel = false;
          renderAll();
        }),
      ]),
      group('Day Index', [
        optBtn('1', state.dayIndex === 1, () => {
          state.dayIndex = 1;
          renderAll();
        }),
        optBtn('13', state.dayIndex === 13, () => {
          state.dayIndex = 13;
          renderAll();
        }),
        optBtn('25', state.dayIndex === 25, () => {
          state.dayIndex = 25;
          renderAll();
        }),
      ]),
      group('Rank & Motion', [
        optBtn('Rank #4', !state.loggedOut && state.hasRank, () => {
          state.hasRank = !state.hasRank;
          renderAll();
        }),
        optBtn('Reduced Motion', state.reducedMotion, () => {
          state.reducedMotion = !state.reducedMotion;
          renderAll();
        }),
      ]),
    ]);

    document.body.appendChild(panelEl);
    currentControls = panelEl;
  };

  const renderAll = (): void => {
    renderHome();
    renderControls();
  };

  renderAll();
}
