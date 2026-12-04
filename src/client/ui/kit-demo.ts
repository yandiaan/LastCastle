// LAST CASTLE — Standalone UI Kit & SFX review page (not registered in devvit.json).

import { PALETTE_ENTRIES } from './palette';
import {
  ICONS,
  crown,
  gold,
  heart,
  heartEmpty,
  motionOff,
  share,
  skull,
  soundOff,
  soundOn,
  sword,
  trophy,
  type IconName,
} from './icons';
import { button, h, panel, svgNode, toast } from './dom';
import { applyReducedMotion, initPreferences, isReducedMotion } from './preferences';
import { SFX_NAMES, isSoundEnabled, playSfx, setSoundEnabled, unlockAudio } from '../audio/sfx';

const root = document.getElementById('demo-root');

function iconEl(markup: string): Element | null {
  const el = svgNode(markup);
  if (el) el.classList.add('lc-icon');
  return el;
}

function buildDemo(mount: HTMLElement): void {
  initPreferences({ sound: true, reducedMotion: false });

  // Header + preference toggles
  const updatePrefButtons = (): void => {
    const sound = isSoundEnabled();
    soundBtn.setAttribute('aria-pressed', sound ? 'true' : 'false');
    soundBtn.replaceChildren();
    const sIcon = iconEl(sound ? soundOn({ size: 16 }) : soundOff({ size: 16 }));
    if (sIcon) soundBtn.appendChild(sIcon);
    soundBtn.appendChild(h('span', null, sound ? 'SFX ON' : 'SFX OFF'));

    const rm = isReducedMotion();
    motionBtn.setAttribute('aria-pressed', rm ? 'true' : 'false');
    motionBtn.replaceChildren();
    const mIcon = iconEl(motionOff({ size: 16 }));
    if (mIcon) motionBtn.appendChild(mIcon);
    motionBtn.appendChild(h('span', null, rm ? 'MOTION: OFF' : 'MOTION: ON'));
  };

  const soundBtn = button('SFX ON', {
    variant: 'ghost',
    icon: soundOn({ size: 16 }),
    ariaPressed: true,
    onClick: () => {
      unlockAudio();
      const next = !isSoundEnabled();
      setSoundEnabled(next);
      updatePrefButtons();
      if (next) playSfx('click');
      toast(next ? 'Sound enabled' : 'Sound muted');
    },
  });

  const motionBtn = button('MOTION: ON', {
    variant: 'ghost',
    icon: motionOff({ size: 16 }),
    ariaPressed: false,
    onClick: () => {
      unlockAudio();
      const next = !isReducedMotion();
      applyReducedMotion(next);
      updatePrefButtons();
      playSfx('click');
      toast(next ? 'Reduced motion enabled' : 'Reduced motion disabled');
    },
  });

  const header = panel(
    [
      h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' } }, [
        h('div', null, [
          h('h1', { className: 'lc-title' }, 'LAST CASTLE'),
          h('p', { className: 'lc-muted', style: { margin: '4px 0 0' } }, 'UI KIT & SFX REVIEW · 360×640 PORTRAIT'),
        ]),
        iconEl(crown({ size: 32, label: 'Warlord crown' })),
      ]),
      h('div', { className: 'lc-actions', style: { marginTop: '12px' } }, [soundBtn, motionBtn]),
    ],
    { variant: 'raised' },
  );

  // Buttons panel
  const buttonsPanel = panel(
    [
      h('div', { className: 'lc-actions' }, [
        button('DEFEND', {
          variant: 'primary',
          icon: sword({ size: 16 }),
          fullWidth: true,
          onClick: () => {
            unlockAudio();
            playSfx('waveStart');
            toast('Defending the castle!', { variant: 'success' });
          },
        }),
        button('FORGE RAID', {
          variant: 'secondary',
          icon: skull({ size: 16 }),
          onClick: () => {
            unlockAudio();
            playSfx('click');
            toast('Opened Forge Your Raid');
          },
        }),
        button('ABANDON', {
          variant: 'danger',
          onClick: () => {
            unlockAudio();
            playSfx('error');
            toast('Ranked run forfeited', { variant: 'error' });
          },
        }),
        button('SHARE', {
          variant: 'ghost',
          icon: share({ size: 16 }),
          onClick: () => {
            unlockAudio();
            playSfx('sell');
            toast('Result shared to thread', { variant: 'success' });
          },
        }),
        button('LOCKED', {
          variant: 'secondary',
          disabled: true,
        }),
      ]),
    ],
    { title: 'Buttons (>= 44px tap targets)' },
  );

  // Panels showcase
  const panelsSection = panel(
    [
      panel(h('p', { style: { margin: '0' } }, 'Inset stone well — good for stat readouts & raid slots.'), {
        variant: 'inset',
      }),
      panel(
        [
          h('p', { className: 'lc-heading', style: { marginBottom: '4px' } }, 'DAY 13 DECREE'),
          h('p', { style: { margin: '0' } }, 'Parchment scroll panel for daily modifier & Warlord decree.'),
        ],
        { variant: 'parchment' },
      ),
      panel(
        h('p', { style: { margin: '0' } }, 'Danger panel — ranked run warning or castle breach alert.'),
        { variant: 'danger' },
      ),
    ],
    { title: 'Panel Variants' },
  );

  // Badges + Hearts + Budget bar
  let hp = 16;
  const maxHp = 20;
  const heartsRow = h('div', { className: 'lc-hearts' });

  const renderHearts = (): void => {
    heartsRow.replaceChildren();
    const iconsWrap = h('div', { className: 'lc-hearts__icons' });
    const shownHearts = 5;
    const filled = Math.ceil((hp / maxHp) * shownHearts);
    for (let i = 0; i < shownHearts; i++) {
      const hEl = iconEl(i < filled ? heart({ size: 16 }) : heartEmpty({ size: 16 }));
      if (hEl) iconsWrap.appendChild(hEl);
    }
    heartsRow.appendChild(iconsWrap);
    heartsRow.appendChild(h('span', { className: 'lc-hearts__count' }, `${hp}/${maxHp} HP`));
  };
  renderHearts();

  let budget = 24;
  const maxBudget = 30;
  const budgetRoot = h('div', { className: 'lc-budget' });
  const budgetLabel = h('span', { className: 'lc-num' });
  const budgetFill = h('div', { className: 'lc-budget__fill' });

  budgetRoot.appendChild(
    h('div', { className: 'lc-budget__header' }, [h('span', null, 'RAID BUDGET'), budgetLabel]),
  );
  budgetRoot.appendChild(h('div', { className: 'lc-budget__track' }, budgetFill));

  const renderBudget = (): void => {
    const pct = Math.min(100, Math.round((budget / maxBudget) * 100));
    budgetLabel.textContent = `${budget} / ${maxBudget} PTS`;
    budgetFill.style.width = `${pct}%`;
    budgetRoot.classList.toggle('lc-budget--over', budget > maxBudget);
  };
  renderBudget();

  const statusPanel = panel(
    [
      h('div', { className: 'lc-actions', style: { marginBottom: '12px' } }, [
        h('span', { className: 'lc-badge lc-badge--warlord' }, [iconEl(crown({ size: 14 })), 'WARLORD']),
        h('span', { className: 'lc-badge lc-badge--gold' }, [iconEl(gold({ size: 14 })), '120G']),
        h('span', { className: 'lc-badge lc-badge--danger' }, 'RANKED'),
        h('span', { className: 'lc-badge lc-badge--frost' }, 'FROST'),
        h('span', { className: 'lc-badge lc-badge--magic' }, 'ARCANE'),
        h('span', { className: 'lc-badge lc-badge--slime' }, 'REGEN'),
      ]),
      h('div', { style: { marginBottom: '12px' } }, [
        heartsRow,
        h('div', { className: 'lc-actions', style: { marginTop: '8px' } }, [
          button('-2 HP', {
            variant: 'danger',
            onClick: () => {
              unlockAudio();
              hp = Math.max(0, hp - 2);
              renderHearts();
              playSfx('leak');
            },
          }),
          button('HEAL', {
            variant: 'secondary',
            onClick: () => {
              unlockAudio();
              hp = Math.min(maxHp, hp + 4);
              renderHearts();
              playSfx('promote');
            },
          }),
        ]),
      ]),
      budgetRoot,
      h('div', { className: 'lc-actions', style: { marginTop: '8px' } }, [
        button('+4 PTS', {
          variant: 'secondary',
          onClick: () => {
            unlockAudio();
            budget = Math.min(36, budget + 4);
            renderBudget();
            playSfx(budget > maxBudget ? 'error' : 'build');
          },
        }),
        button('RESET', {
          variant: 'ghost',
          onClick: () => {
            unlockAudio();
            budget = 18;
            renderBudget();
            playSfx('click');
          },
        }),
      ]),
    ],
    { title: 'Badges, Hearts & Budget Bar' },
  );

  // Tabs + Leaderboard list rows
  let activeTab: 'today' | 'warlords' = 'today';
  const listEl = h('ul', { className: 'lc-list', style: { marginTop: '8px' } });

  const tabToday = h('button', {
    className: 'lc-tab',
    type: 'button',
    role: 'tab',
    ariaSelected: true,
    onClick: () => {
      unlockAudio();
      playSfx('click');
      activeTab = 'today';
      renderTabs();
    },
  }, [iconEl(trophy({ size: 14 })), 'TODAY']);

  const tabWarlords = h('button', {
    className: 'lc-tab',
    type: 'button',
    role: 'tab',
    ariaSelected: false,
    onClick: () => {
      unlockAudio();
      playSfx('click');
      activeTab = 'warlords';
      renderTabs();
    },
  }, [iconEl(crown({ size: 14 })), 'HALL OF WARLORDS']);

  const renderTabs = (): void => {
    tabToday.setAttribute('aria-selected', activeTab === 'today' ? 'true' : 'false');
    tabWarlords.setAttribute('aria-selected', activeTab === 'warlords' ? 'true' : 'false');
    listEl.replaceChildren();

    const rows =
      activeTab === 'today'
        ? [
            { rank: '#1', name: 'u/iron_citadel', meta: '24,810', me: false },
            { rank: '#2', name: 'u/pixel_archer', meta: '23,440', me: true },
            { rank: '#3', name: 'u/goblin_bane', meta: '21,900', me: false },
          ]
        : [
            { rank: '#1', name: 'u/dread_lord (Day 9)', meta: '14.2 HP', me: false },
            { rank: '#2', name: 'u/slime_queen (Day 11)', meta: '11.8 HP', me: false },
            { rank: '#3', name: 'u/ghost_king (Day 12)', meta: '9.5 HP', me: false },
          ];

    for (const row of rows) {
      listEl.appendChild(
        h('li', { className: row.me ? 'lc-row lc-row--highlight' : 'lc-row' }, [
          h('span', { className: 'lc-row__rank' }, row.rank),
          h('span', { className: 'lc-row__main' }, row.name),
          h('span', { className: 'lc-row__meta' }, row.meta),
        ]),
      );
    }
  };
  renderTabs();

  const tabsPanel = panel(
    [h('div', { className: 'lc-tabs', role: 'tablist' }, [tabToday, tabWarlords]), listEl],
    { title: 'Tabs & List Rows' },
  );

  // Icons grid
  const iconNames: readonly IconName[] = [
    'physical',
    'magic',
    'air',
    'ghost',
    'armor',
    'gold',
    'heart',
    'heartEmpty',
    'crown',
    'skull',
    'sword',
    'shield',
    'soundOn',
    'soundOff',
    'motionOff',
    'trophy',
    'share',
  ];

  const iconGrid = h('div', {
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
      gap: '8px',
    },
  });

  for (const name of iconNames) {
    const fn = ICONS[name];
    iconGrid.appendChild(
      h(
        'div',
        {
          className: 'lc-panel lc-panel--inset',
          style: {
            margin: '0',
            padding: '8px 4px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '6px',
            textAlign: 'center',
          },
        },
        [
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, [
            iconEl(fn({ size: 16 })),
            iconEl(fn({ size: 32 })),
          ]),
          h('span', { style: { fontSize: '10px', color: 'var(--lc-parchment)' } }, name),
        ],
      ),
    );
  }

  const iconsPanel = panel(iconGrid, { title: `Pixel Icons (${iconNames.length}) — 16px & 32px` });

  // SFX soundboard
  const sfxGrid = h('div', {
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
      gap: '8px',
    },
  });

  for (const sfxName of SFX_NAMES) {
    sfxGrid.appendChild(
      button(sfxName, {
        variant: 'secondary',
        fullWidth: true,
        onClick: () => {
          unlockAudio();
          playSfx(sfxName);
          toast(`Played SFX: ${sfxName}`, { durationMs: 1400 });
        },
      }),
    );
  }

  const sfxPanel = panel(sfxGrid, { title: `Procedural WebAudio SFX (${SFX_NAMES.length})` });

  // Palette swatches
  const swatchGrid = h('div', {
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
      gap: '6px',
    },
  });

  for (const [name, hex] of PALETTE_ENTRIES) {
    swatchGrid.appendChild(
      h(
        'div',
        {
          style: {
            border: '2px solid var(--lc-void)',
            background: 'var(--lc-stone-shadow)',
            padding: '4px',
            fontSize: '9px',
            lineHeight: '1.2',
          },
        },
        [
          h('div', {
            style: {
              height: '20px',
              background: hex,
              border: '1px solid var(--lc-void)',
              marginBottom: '4px',
            },
          }),
          h('div', { style: { color: 'var(--lc-parchment-light)', wordBreak: 'break-word' } }, name),
          h('div', { style: { color: 'var(--lc-stone-light)' } }, hex),
        ],
      ),
    );
  }

  const palettePanel = panel(swatchGrid, { title: `Shared Palette (${PALETTE_ENTRIES.length} / 32 colors)` });

  mount.replaceChildren(
    header,
    buttonsPanel,
    panelsSection,
    statusPanel,
    tabsPanel,
    iconsPanel,
    sfxPanel,
    palettePanel,
  );
}

if (root) {
  buildDemo(root);
}
