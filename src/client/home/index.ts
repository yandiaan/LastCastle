// LAST CASTLE — 8-bit Home Hub screen (World View <-> Region View, UI only).
import './home.css';

import type { TodayResponse } from '../../shared/types';
import { playSfx } from '../audio/sfx';
import { MODIFIER_INFO } from '../screens/heroInfo';
import { h, svgNode } from '../ui/dom';
import { crown, shield, sword, trophy } from '../ui/icons';
import { isReducedMotion } from '../ui/preferences';
import {
  backArrowIcon,
  castleCrestIcon,
  checkMarkIcon,
  cloudSvg,
  flameIcon,
  forgeAnvilIcon,
  gearIcon,
  northArrowIcon,
  padlockIcon,
  paintContinentCanvas,
  paintRegionBiomeCanvas,
  wikiBookIcon,
} from './art';
import {
  REGIONS,
  deriveHeaderState,
  getActiveNodeIndex,
  getCompactSnakePositions,
  getNodeState,
  getRegionPopupMessage,
  type HomeLevel,
  type MapNodePosition,
  type RegionMeta,
} from './model';

export type { HomeLevel } from './model';

export type HomeScreenOptions = {
  today: TodayResponse;
  level?: HomeLevel;
  onStart: () => void;
  onLeaderboard: () => void;
  onWiki: () => void;
  onForgeRaid: () => void;
  onSettings: () => void;
};

type HomeView = 'world' | 'region';

function iconEl(markup: string): Element {
  const el = svgNode(markup);
  if (el === null) return h('span', { ariaHidden: true });
  el.classList.add('lc-icon');
  return el;
}

function buildHeader(today: TodayResponse, level?: HomeLevel): HTMLElement {
  const state = deriveHeaderState(today, level);

  const streakChip = state.showStreak
    ? h(
        'span',
        {
          className: state.streakHighlighted
            ? 'lc-home__chip lc-home__chip--streak lc-home__chip--streak-hot'
            : 'lc-home__chip lc-home__chip--streak',
          ariaLabel: `Streak ${state.streakCount} days`,
        },
        [iconEl(flameIcon(state.streakHighlighted, 14)), state.streakCount],
      )
    : null;

  const rankChip =
    state.rankLabel !== null
      ? h(
          'span',
          {
            className: 'lc-home__chip lc-home__chip--rank',
            ariaLabel: `Today rank ${state.rankLabel}`,
          },
          [iconEl(trophy({ size: 12 })), state.rankLabel],
        )
      : null;

  const dayChip = h('span', { className: 'lc-home__chip lc-home__chip--day' }, state.dayLabel);

  const xpRow =
    state.levelBadge !== null
      ? h('div', { className: 'lc-home__xp-row' }, [
          h('span', { className: 'lc-home__level-badge' }, `LV ${state.levelBadge.level}`),
          h(
            'div',
            {
              className: 'lc-home__xp-track',
              role: 'progressbar',
              ariaLabel: `Level ${state.levelBadge.level} progress ${state.levelBadge.progressPct}%`,
              attrs: {
                'aria-valuemin': 0,
                'aria-valuemax': 100,
                'aria-valuenow': state.levelBadge.progressPct,
              },
            },
            [
              h('div', {
                className: 'lc-home__xp-fill',
                style: { width: `${state.levelBadge.progressPct}%` },
              }),
            ],
          ),
          h('span', { className: 'lc-home__xp-pct' }, `${state.levelBadge.progressPct}%`),
        ])
      : null;

  return h('header', { className: 'lc-home__header' }, [
    h('div', { className: 'lc-home__header-top' }, [
      h('div', { className: 'lc-home__user' }, [
        iconEl(castleCrestIcon(16)),
        h('span', { className: 'lc-home__username' }, state.displayName),
      ]),
      h('div', { className: 'lc-home__header-chips' }, [streakChip, rankChip, dayChip]),
    ]),
    xpRow,
  ]);
}

function buildWorldAmbient(): HTMLElement[] {
  const shimmers: ReadonlyArray<readonly [number, number, number]> = [
    [12, 16, 0],
    [88, 16, 0.7],
    [8, 70, 1.1],
    [90, 72, 0.4],
    [36, 90, 0.9],
    [82, 92, 1.4],
  ];

  const items: HTMLElement[] = shimmers.map(([leftPct, topPct, delay]) =>
    h('span', {
      className: 'lc-home__shimmer',
      ariaHidden: true,
      style: {
        left: `${leftPct}%`,
        top: `${topPct}%`,
        'animation-delay': `${delay}s`,
      },
    }),
  );

  // Emberforge volcano lava glow
  items.push(
    h('span', {
      className: 'lc-home__lava-glow',
      ariaHidden: true,
      style: { left: '78%', top: '27%' },
    }),
  );

  // Frostpeak snowfall
  const snowSpots: ReadonlyArray<readonly [number, number, number]> = [
    [36, 9, 0],
    [48, 7, 0.9],
    [60, 10, 1.5],
  ];
  for (const [leftPct, topPct, delay] of snowSpots) {
    items.push(
      h('span', {
        className: 'lc-home__snow',
        ariaHidden: true,
        style: {
          left: `${leftPct}%`,
          top: `${topPct}%`,
          'animation-delay': `${delay}s`,
        },
      }),
    );
  }

  // Shadowfen drifting purple fog
  items.push(
    h('span', {
      className: 'lc-home__fog',
      ariaHidden: true,
      style: { left: '10%', top: '53%' },
    }),
  );

  // Soft pixel clouds drifting across sea/edges
  const cloudSpots: ReadonlyArray<readonly [number, number]> = [
    [10, -8],
    [84, -24],
  ];
  for (const [topPct, delay] of cloudSpots) {
    const cloudEl = svgNode(cloudSvg(58));
    if (cloudEl) {
      cloudEl.classList.add('lc-icon');
      items.push(
        h(
          'div',
          {
            className: 'lc-home__cloud',
            ariaHidden: true,
            style: {
              top: `${topPct}%`,
              'animation-delay': `${delay}s`,
            },
          },
          cloudEl,
        ),
      );
    }
  }

  return items;
}

function buildWorldView(
  onEnterGreenvale: () => void,
  onSelectLocked: (region: RegionMeta) => void,
): HTMLElement {
  const canvas = h('canvas', { className: 'lc-home-world__canvas', ariaHidden: true });
  paintContinentCanvas(canvas);

  const markers = REGIONS.map((region) =>
    h(
      'button',
      {
        type: 'button',
        className: region.unlocked
          ? 'lc-home-region-btn lc-home-region-btn--unlocked'
          : 'lc-home-region-btn lc-home-region-btn--locked',
        ariaLabel: region.unlocked
          ? `${region.name}, open region map`
          : `${region.name}, locked`,
        dataset: { region: region.id, locked: String(!region.unlocked) },
        style: {
          left: `${region.markerXPct}%`,
          top: `${region.markerYPct}%`,
        },
        onClick: () => {
          playSfx('click');
          if (region.unlocked) {
            onEnterGreenvale();
          } else {
            onSelectLocked(region);
          }
        },
      },
      [
        h('span', { className: 'lc-home-region__dot', ariaHidden: true }),
        h('span', { className: 'lc-home-region__tag' }, [
          region.unlocked ? null : iconEl(padlockIcon(10)),
          region.name,
        ]),
      ],
    ),
  );

  return h('div', { className: 'lc-home-world', role: 'region', ariaLabel: 'World continent map' }, [
    canvas,
    ...buildWorldAmbient(),
    ...markers,
  ]);
}

function buildLockedPopup(region: RegionMeta, onClose: () => void): HTMLElement {
  return h(
    'div',
    {
      className: 'lc-home-popup-backdrop',
      role: 'dialog',
      ariaLabel: `${region.name} locked`,
      onClick: (event) => {
        if (event.target === event.currentTarget) onClose();
      },
    },
    [
      h('div', { className: 'lc-home-popup' }, [
        h('div', { className: 'lc-home-popup__head' }, [
          iconEl(padlockIcon(14)),
          h('span', null, region.name),
        ]),
        h('p', { className: 'lc-home-popup__msg' }, getRegionPopupMessage(region)),
        h(
          'button',
          {
            type: 'button',
            className: 'lc-home-popup__close',
            onClick: () => {
              playSfx('click');
              onClose();
            },
          },
          'OK',
        ),
      ]),
    ],
  );
}

function buildCompactNode(
  pos: MapNodePosition,
  activeNodeIndex: number,
  onStart: () => void,
): HTMLElement {
  const state = getNodeState(pos.index, activeNodeIndex);
  const posStyle = {
    left: `${pos.xPct}%`,
    top: `${pos.yPct}%`,
  };

  if (state === 'today') {
    return h(
      'button',
      {
        type: 'button',
        className: 'lc-home-node lc-home-node--today',
        ariaLabel: `Day ${pos.index}, start today's siege`,
        dataset: { nodeIndex: String(pos.index), nodeState: 'today' },
        style: posStyle,
        onClick: () => {
          playSfx('click');
          onStart();
        },
      },
      [
        h('span', { className: 'lc-home-node__today-pip', ariaHidden: true }, 'TODAY'),
        h('span', { className: 'lc-home-node__day' }, `Day ${pos.index}`),
      ],
    );
  }

  if (state === 'visited') {
    return h(
      'div',
      {
        className: 'lc-home-node lc-home-node--visited',
        ariaLabel: `Day ${pos.index}, visited`,
        dataset: { nodeIndex: String(pos.index), nodeState: 'visited' },
        style: posStyle,
      },
      [
        h('span', { className: 'lc-home-node__meta', ariaHidden: true }, iconEl(checkMarkIcon(10))),
        h('span', { className: 'lc-home-node__day' }, `Day ${pos.index}`),
      ],
    );
  }

  return h(
    'div',
    {
      className: 'lc-home-node lc-home-node--future',
      ariaLabel: `Day ${pos.index}, upcoming`,
      dataset: { nodeIndex: String(pos.index), nodeState: 'future' },
      style: posStyle,
    },
    [h('span', { className: 'lc-home-node__day' }, `Day ${pos.index}`)],
  );
}

function buildRegionView(
  activeNodeIndex: number,
  onBack: () => void,
  onStart: () => void,
): HTMLElement {
  const positions = getCompactSnakePositions();
  const canvas = h('canvas', { className: 'lc-home-region__canvas', ariaHidden: true });
  paintRegionBiomeCanvas(canvas, positions);

  const nodes = positions.map((pos) => buildCompactNode(pos, activeNodeIndex, onStart));

  const bar = h('div', { className: 'lc-home-region__bar' }, [
    h(
      'button',
      {
        type: 'button',
        className: 'lc-home-region__back',
        ariaLabel: 'Back to world map',
        onClick: () => {
          playSfx('click');
          onBack();
        },
      },
      [iconEl(backArrowIcon(14)), 'World'],
    ),
    h('div', { className: 'lc-home-region__title-pill' }, [
      h('h2', { className: 'lc-home-region__title' }, 'Greenvale'),
      h('span', { className: 'lc-home-region__sub' }, 'Day 1–20'),
    ]),
  ]);

  const nextArrow = h(
    'div',
    { className: 'lc-home-region__next', ariaHidden: true },
    [iconEl(northArrowIcon(11)), 'Frostpeak'],
  );

  const stage = h('div', { className: 'lc-home-region__stage' }, [canvas, nextArrow, ...nodes]);

  return h(
    'section',
    { className: 'lc-home-region', ariaLabel: 'Greenvale region map' },
    [bar, stage],
  );
}

function buildBottomDock(today: TodayResponse, options: HomeScreenOptions): HTMLElement {
  const modifier = MODIFIER_INFO[today.modifier];
  const hasWarlord = today.warlord !== undefined;
  const warlordLabel = hasWarlord && today.warlord ? `u/${today.warlord.username}` : 'Default Raid';

  const todayCard = h('section', { className: 'lc-home__today-card', ariaLabel: 'Today raid summary' }, [
    h('div', { className: 'lc-home__today-warlord' }, [
      h('div', { className: 'lc-home__warlord-left' }, [
        iconEl(hasWarlord ? crown({ size: 16 }) : shield({ size: 16 })),
        h('span', { className: 'lc-home__warlord-name' }, warlordLabel),
      ]),
      h('span', { className: 'lc-home__warlord-tag' }, hasWarlord ? 'Warlord' : 'Wave 8'),
    ]),
    h('p', { className: 'lc-home__today-mod' }, [
      h('span', { className: 'lc-home__mod-name' }, `${modifier.name}: `),
      modifier.effect,
    ]),
  ]);

  const defendBtn = h(
    'button',
    {
      type: 'button',
      className: 'lc-home__defend-btn',
      onClick: () => {
        playSfx('click');
        options.onStart();
      },
    },
    [iconEl(sword({ size: 20 })), 'DEFEND'],
  );

  const navTab = (label: string, iconMarkup: string, onSelect: () => void): HTMLButtonElement =>
    h(
      'button',
      {
        type: 'button',
        className: 'lc-home__nav-btn',
        onClick: () => {
          playSfx('click');
          onSelect();
        },
      },
      [iconEl(iconMarkup), h('span', { className: 'lc-home__nav-label' }, label)],
    );

  const nav = h('nav', { className: 'lc-home__nav', ariaLabel: 'Home navigation' }, [
    navTab('Leaderboard', trophy({ size: 16 }), options.onLeaderboard),
    navTab('Wiki', wikiBookIcon(16), options.onWiki),
    navTab('Forge Raid', forgeAnvilIcon(16), options.onForgeRaid),
    navTab('Settings', gearIcon(16), options.onSettings),
  ]);

  return h('div', { className: 'lc-home__dock' }, [todayCard, defendBtn, nav]);
}

export const createHomeScreen = (options: HomeScreenOptions): HTMLElement => {
  const { today, level } = options;
  const activeNodeIndex = getActiveNodeIndex(today.dayIndex);
  const header = buildHeader(today, level);
  const mapArea = h('div', { className: 'lc-home__map-area' });
  const dock = buildBottomDock(today, options);

  let view: HomeView = 'world';
  let lockedPopupRegion: RegionMeta | null = null;

  const renderMap = (): void => {
    if (view === 'region') {
      mapArea.replaceChildren(
        buildRegionView(
          activeNodeIndex,
          () => {
            view = 'world';
            lockedPopupRegion = null;
            renderMap();
          },
          options.onStart,
        ),
      );
      return;
    }

    const worldEl = buildWorldView(
      () => {
        view = 'region';
        lockedPopupRegion = null;
        renderMap();
      },
      (region) => {
        lockedPopupRegion = region;
        renderMap();
      },
    );

    const children: Array<HTMLElement | null> = [
      worldEl,
      lockedPopupRegion !== null
        ? buildLockedPopup(lockedPopupRegion, () => {
            lockedPopupRegion = null;
            renderMap();
          })
        : null,
    ];
    mapArea.replaceChildren(...children.filter((el): el is HTMLElement => el !== null));
  };

  renderMap();

  return h(
    'div',
    {
      className: isReducedMotion() ? 'lc-home lc-home--reduced-motion' : 'lc-home',
    },
    [header, mapArea, dock],
  );
};
