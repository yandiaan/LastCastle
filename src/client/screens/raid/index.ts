// Forge Your Raid (B-10) — Champion's Raid builder (PRD §2.5, US-4).

import './raid.css';

import {
  BOSS_IDS,
  TRAIT_IDS,
  TRAIT_RAID_COST,
  UNIT_RAID_COST,
  VILLAIN_IDS,
  isBoss,
} from '../../../shared/content';
import { ENABLED_TRAITS, validateRaid } from '../../../shared/daily';
import {
  RAID_BUDGET,
  RAID_MAX_BOSSES,
  RAID_MAX_UNITS,
  type RaidSpec,
  type SpawnSpec,
  type TraitId,
  type UnitId,
} from '../../../shared/types';
import { ApiRequestError, getMyRaid, saveRaid } from '../../api';
import { playSfx, unlockAudio } from '../../audio/sfx';
import { useFixture } from '../../fixtures/today';
import { button, h, panel, svgNode, toast } from '../../ui/dom';
import { crown, renderIcon, skull, sword } from '../../ui/icons';
import {
  addUnit,
  canAddUnit,
  canMoveUnit,
  canToggleTrait,
  createEmptyState,
  createStateFromRaid,
  formatRaidSummary,
  getBossCount,
  getEnabledPaletteUnits,
  getSpawnCost,
  getSpentBudget,
  moveUnit,
  removeUnit,
  selectUnit,
  toRaidSpec,
  toggleTrait,
  type RaidEditorState,
} from './model';
import { ICON_LABELS, TRAIT_META, UNIT_META, unitPortrait } from './portraits';

export type RaidEditorOptions = {
  /** Returns to the previous screen (result). */
  onBack: () => void;
};

const FIXTURE_STORAGE_KEY = 'last-castle:fixture-raid';

const ALL_UNITS: readonly UnitId[] = [...VILLAIN_IDS, ...BOSS_IDS];

function findUnitId(value: unknown): UnitId | undefined {
  if (typeof value !== 'string') return undefined;
  return ALL_UNITS.find((id) => id === value);
}

function findTraitId(value: unknown): TraitId | undefined {
  if (typeof value !== 'string') return undefined;
  return TRAIT_IDS.find((id) => id === value);
}

function parseFixtureRaid(raw: string): RaidSpec | null {
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== 'object' || parsed === null || !('units' in parsed)) {
    return null;
  }
  const rawUnits: unknown = parsed.units;
  if (!Array.isArray(rawUnits)) return null;

  const units: SpawnSpec[] = [];
  for (const item of rawUnits) {
    if (typeof item !== 'object' || item === null || !('unit' in item) || !('traits' in item)) {
      return null;
    }
    const unit = findUnitId(item.unit);
    const rawTraits: unknown = item.traits;
    if (unit === undefined || !Array.isArray(rawTraits)) {
      return null;
    }
    const traits: TraitId[] = [];
    for (const rawTrait of rawTraits) {
      const trait = findTraitId(rawTrait);
      if (trait === undefined) return null;
      traits.push(trait);
    }
    units.push({ unit, traits });
  }
  return { units };
}

function readFixtureRaid(): RaidSpec | null {
  try {
    const raw = window.sessionStorage.getItem(FIXTURE_STORAGE_KEY);
    if (!raw) return null;
    return parseFixtureRaid(raw);
  } catch {
    return null;
  }
}

function writeFixtureRaid(raid: RaidSpec): void {
  try {
    window.sessionStorage.setItem(FIXTURE_STORAGE_KEY, JSON.stringify(raid));
  } catch {
    // Ignore storage quota / privacy mode errors in fixture preview.
  }
}

function iconEl(markup: string): Element | null {
  const el = svgNode(markup);
  if (el) el.classList.add('lc-icon');
  return el;
}

export const createRaidEditorScreen = (opts: RaidEditorOptions): HTMLElement => {
  let state: RaidEditorState = createEmptyState();
  let errors: readonly string[] = [];
  let isLoading = true;
  let isSaving = false;
  let hasSavedRaid = false;

  const root = h('section', {
    className: 'lc-raid',
    ariaLabel: 'Forge Your Raid',
  });

  // Top bar with Back button top-left
  const backBtn = button('< BACK', {
    variant: 'ghost',
    ariaLabel: 'Back',
    onClick: () => {
      unlockAudio();
      playSfx('click');
      opts.onBack();
    },
  });

  const topbar = h('header', { className: 'lc-raid__topbar' }, [
    backBtn,
    h('div', { className: 'lc-raid__title-wrap' }, [
      h('h1', { className: 'lc-title lc-raid__title' }, 'FORGE YOUR RAID'),
      h('p', { className: 'lc-raid__subtitle' }, 'WAVE 8 IF YOU RANK #1'),
    ]),
  ]);

  // Budget bar & counters
  const budgetRoot = h('div', { className: 'lc-budget' });
  const budgetValue = h('span', { className: 'lc-num' });
  const budgetFill = h('div', { className: 'lc-budget__fill' });
  budgetRoot.appendChild(
    h('div', { className: 'lc-budget__header' }, [h('span', null, 'RAID BUDGET'), budgetValue]),
  );
  budgetRoot.appendChild(h('div', { className: 'lc-budget__track' }, budgetFill));

  const unitCountBadge = h('span', { className: 'lc-badge lc-num' });
  const bossCountBadge = h('span', { className: 'lc-badge lc-badge--warlord lc-num' });

  const metersPanel = panel(
    h('div', { className: 'lc-raid__meters' }, [
      budgetRoot,
      h('div', { className: 'lc-raid__counts' }, [unitCountBadge, bossCountBadge]),
    ]),
    { variant: 'raised' },
  );

  // Palette panel
  const paletteGrid = h('div', { className: 'lc-raid__palette' });
  const palettePanel = panel(paletteGrid, { title: 'Add Villains & Boss' });

  // 12-slot order strip + selected unit inspector
  const stripEl = h('div', { className: 'lc-raid__strip' });
  const inspectorEl = h('div', { className: 'lc-raid__inspector' });
  const orderPanel = panel([stripEl, inspectorEl], { title: 'Spawn Order (12 Slots)' });

  // Preview & Save panel
  const summaryText = h('p', { className: 'lc-raid__summary' });
  const summaryCost = h('span', { className: 'lc-badge lc-badge--gold lc-num' });
  const errorsList = h('ul', {
    className: 'lc-raid__errors',
    role: 'alert',
    ariaLive: 'assertive',
  });
  const overwriteNote = h(
    'p',
    { className: 'lc-raid__note' },
    'Saving again overwrites your raid for today.',
  );

  const saveBtn = button('SAVE RAID', {
    variant: 'primary',
    icon: sword({ size: 16 }),
    fullWidth: true,
    onClick: () => {
      void handleSave();
    },
  });

  const clearBtn = button('CLEAR', {
    variant: 'ghost',
    ariaLabel: 'Clear all units',
    onClick: () => {
      unlockAudio();
      if (state.units.length === 0) return;
      playSfx('click');
      state = createEmptyState();
      errors = [];
      render();
    },
  });

  const previewPanel = panel(
    [
      h(
        'div',
        {
          style: {
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '8px',
            marginBottom: '8px',
          },
        },
        [summaryText, summaryCost],
      ),
      errorsList,
      h('div', { className: 'lc-raid__save-row', style: { marginTop: '8px' } }, [saveBtn, clearBtn]),
      h('div', { style: { marginTop: '8px' } }, overwriteNote),
    ],
    { title: 'Preview & Save' },
  );

  root.replaceChildren(topbar, metersPanel, palettePanel, orderPanel, previewPanel);

  function renderMeters(): void {
    const spent = getSpentBudget(state);
    const pct = Math.min(100, Math.round((spent / RAID_BUDGET) * 100));
    budgetValue.textContent = `${spent} / ${RAID_BUDGET} PTS`;
    budgetFill.style.width = `${pct}%`;
    budgetRoot.classList.toggle('lc-budget--over', spent > RAID_BUDGET);

    const unitIcon = iconEl(skull({ size: 12 }));
    unitCountBadge.replaceChildren(
      ...(unitIcon ? [unitIcon] : []),
      `UNITS ${state.units.length}/${RAID_MAX_UNITS}`,
    );
    const bossIcon = iconEl(crown({ size: 12 }));
    bossCountBadge.replaceChildren(
      ...(bossIcon ? [bossIcon] : []),
      `BOSS ${getBossCount(state)}/${RAID_MAX_BOSSES}`,
    );
  }

  function renderPalette(): void {
    const units = getEnabledPaletteUnits();
    const tiles: HTMLElement[] = [];

    for (const unitId of units) {
      const meta = UNIT_META[unitId];
      const cost = UNIT_RAID_COST[unitId];
      const check = canAddUnit(state, unitId);
      const boss = isBoss(unitId);

      const iconsWrap = h('span', { className: 'lc-raid__tile-icons' });
      for (const iconName of meta.keyIcons) {
        const label = ICON_LABELS[iconName];
        const el = iconEl(
          renderIcon(iconName, label !== undefined ? { size: 12, label } : { size: 12 }),
        );
        if (el) iconsWrap.appendChild(el);
      }

      const reasonText = check.allowed ? `Add ${meta.name} (${cost} pts)` : `${meta.name} (${cost} pts): ${check.reason}`;
      const tile = h(
        'button',
        {
          type: 'button',
          className: boss ? 'lc-raid__tile lc-raid__tile--boss' : 'lc-raid__tile',
          disabled: isSaving || !check.allowed,
          title: reasonText,
          ariaLabel: reasonText,
          onClick: () => {
            unlockAudio();
            const currentCheck = canAddUnit(state, unitId);
            if (!currentCheck.allowed) {
              playSfx('error');
              return;
            }
            state = addUnit(state, unitId);
            errors = [];
            playSfx('build');
            render();
          },
        },
        [
          unitPortrait(unitId, 'md'),
          h('span', { className: 'lc-raid__tile-info' }, [
            h('span', { className: 'lc-raid__tile-name' }, meta.name),
            h('span', { className: 'lc-raid__tile-meta' }, [
              h('span', null, `${cost} PT`),
              iconsWrap,
            ]),
          ]),
        ],
      );

      tiles.push(tile);
    }

    paletteGrid.replaceChildren(...tiles);
  }

  function renderStrip(): void {
    const slots: HTMLElement[] = [];

    for (let i = 0; i < RAID_MAX_UNITS; i++) {
      const spawn = state.units[i];
      if (!spawn) {
        slots.push(
          h(
            'div',
            {
              className: 'lc-raid__slot lc-raid__slot--empty',
              ariaLabel: `Slot ${i + 1} empty`,
            },
            h('span', { className: 'lc-raid__slot-num' }, String(i + 1)),
          ),
        );
        continue;
      }

      const selected = state.selectedIndex === i;
      const meta = UNIT_META[spawn.unit];
      const traitBadges: (Element | null)[] = [];
      if (isBoss(spawn.unit)) {
        traitBadges.push(iconEl(crown({ size: 11 })));
      } else {
        for (const trait of spawn.traits) {
          traitBadges.push(iconEl(renderIcon(TRAIT_META[trait].icon, { size: 11 })));
        }
      }

      const traitSummary =
        spawn.traits.length > 0
          ? ` (${spawn.traits.map((t) => TRAIT_META[t].name).join(', ')})`
          : '';
      const slotClasses = selected
        ? 'lc-raid__slot lc-raid__slot--filled lc-raid__slot--selected'
        : 'lc-raid__slot lc-raid__slot--filled';

      slots.push(
        h(
          'button',
          {
            type: 'button',
            className: slotClasses,
            ariaPressed: selected,
            ariaLabel: `Slot ${i + 1}: ${meta.name}${traitSummary}, ${getSpawnCost(spawn)} pts`,
            title: `#${i + 1} ${meta.name}${traitSummary}`,
            onClick: () => {
              unlockAudio();
              playSfx('click');
              state = selectUnit(state, i);
              render();
            },
          },
          [
            h('span', { className: 'lc-raid__slot-num' }, String(i + 1)),
            unitPortrait(spawn.unit, 'sm'),
            h('span', { className: 'lc-raid__slot-traits' }, traitBadges),
          ],
        ),
      );
    }

    stripEl.replaceChildren(...slots);
  }

  function renderInspector(): void {
    const idx = state.selectedIndex;
    const spawn = idx !== null ? state.units[idx] : undefined;

    if (idx === null || !spawn) {
      inspectorEl.replaceChildren(
        h(
          'p',
          { className: 'lc-muted', style: { margin: '0', fontSize: 'var(--lc-text-xs)' } },
          isLoading
            ? 'Loading your raid...'
            : 'Tap a villain above to add it, then tap a slot to add traits or reorder.',
        ),
      );
      return;
    }

    const meta = UNIT_META[spawn.unit];
    const boss = isBoss(spawn.unit);
    const totalUnitCost = getSpawnCost(spawn);

    const head = h('div', { className: 'lc-raid__inspector-head' }, [
      unitPortrait(spawn.unit, 'sm'),
      h('span', { className: 'lc-raid__inspector-title' }, `#${idx + 1} ${meta.name}`),
      h('span', { className: 'lc-raid__inspector-cost' }, `${totalUnitCost} PT`),
    ]);

    const traitSection = h('div', { className: 'lc-raid__traits' });
    for (const trait of ENABLED_TRAITS) {
      const tMeta = TRAIT_META[trait];
      const tCost = TRAIT_RAID_COST[trait];
      const check = canToggleTrait(state, idx, trait);
      const label = `${tMeta.name} +${tCost}`;
      const reason = check.allowed
        ? `${check.active ? 'Remove' : 'Add'} ${tMeta.name} (+${tCost} pts)`
        : `${label}: ${check.reason}`;

      traitSection.appendChild(
        button(label, {
          variant: 'secondary',
          icon: renderIcon(tMeta.icon, { size: 14 }),
          className: 'lc-raid__trait-btn',
          ariaPressed: check.active,
          disabled: isSaving || !check.allowed,
          title: reason,
          ariaLabel: reason,
          onClick: () => {
            unlockAudio();
            const current = canToggleTrait(state, idx, trait);
            if (!current.allowed) {
              playSfx('error');
              return;
            }
            state = toggleTrait(state, idx, trait);
            errors = [];
            playSfx(current.active ? 'click' : 'promote');
            render();
          },
        }),
      );
    }

    const controls = h('div', { className: 'lc-raid__controls' }, [
      button('< LEFT', {
        variant: 'secondary',
        ariaLabel: 'Move left',
        title: 'Move left',
        disabled: isSaving || !canMoveUnit(state, idx, -1),
        onClick: () => {
          unlockAudio();
          state = moveUnit(state, idx, -1);
          playSfx('click');
          render();
        },
      }),
      button('RIGHT >', {
        variant: 'secondary',
        ariaLabel: 'Move right',
        title: 'Move right',
        disabled: isSaving || !canMoveUnit(state, idx, 1),
        onClick: () => {
          unlockAudio();
          state = moveUnit(state, idx, 1);
          playSfx('click');
          render();
        },
      }),
      button('REMOVE', {
        variant: 'danger',
        ariaLabel: 'Remove unit',
        title: 'Remove unit',
        disabled: isSaving,
        onClick: () => {
          unlockAudio();
          state = removeUnit(state, idx);
          errors = [];
          playSfx('sell');
          render();
        },
      }),
    ]);

    const children: HTMLElement[] = [head, traitSection];
    if (boss) {
      children.push(h('p', { className: 'lc-raid__boss-note' }, 'Bosses cannot take traits.'));
    }
    children.push(controls);
    inspectorEl.replaceChildren(...children);
  }

  function renderPreview(): void {
    const raid = toRaidSpec(state);
    const spent = getSpentBudget(state);
    summaryText.textContent = formatRaidSummary(
      raid,
      (id: UnitId) => UNIT_META[id].name,
      (t) => TRAIT_META[t].name,
    );
    summaryCost.textContent = `${spent}/${RAID_BUDGET} PT`;

    if (errors.length > 0) {
      errorsList.style.display = 'flex';
      errorsList.replaceChildren(...errors.map((err) => h('li', null, err)));
    } else {
      errorsList.style.display = 'none';
      errorsList.replaceChildren();
    }

    saveBtn.disabled = isSaving || isLoading;
    const saveLabel = saveBtn.querySelector('span');
    if (saveLabel) {
      saveLabel.textContent = isSaving ? 'SAVING...' : 'SAVE RAID';
    }
    clearBtn.disabled = isSaving || isLoading || state.units.length === 0;
    overwriteNote.textContent = hasSavedRaid
      ? 'Raid saved for today. Saving again overwrites it.'
      : 'Saving again overwrites your raid for today.';
  }

  function render(): void {
    renderMeters();
    renderPalette();
    renderStrip();
    renderInspector();
    renderPreview();
  }

  async function handleSave(): Promise<void> {
    unlockAudio();
    const raid = toRaidSpec(state);
    const localErrors = validateRaid(raid);
    if (localErrors.length > 0) {
      errors = localErrors;
      playSfx('error');
      render();
      return;
    }

    errors = [];
    isSaving = true;
    render();

    try {
      if (useFixture()) {
        writeFixtureRaid(raid);
        hasSavedRaid = true;
        playSfx('promote');
        toast('Raid saved - it attacks tomorrow if you rank #1.', { variant: 'success' });
      } else {
        const res = await saveRaid(raid);
        if (!res.ok || (res.errors && res.errors.length > 0)) {
          errors = res.errors && res.errors.length > 0 ? res.errors : ['Could not save raid.'];
          playSfx('error');
        } else {
          hasSavedRaid = true;
          playSfx('promote');
          toast('Raid saved - it attacks tomorrow if you rank #1.', { variant: 'success' });
        }
      }
    } catch (err) {
      const msg = err instanceof ApiRequestError ? err.message : 'Failed to save raid. Try again.';
      errors = [msg];
      playSfx('error');
    } finally {
      isSaving = false;
      render();
    }
  }

  async function loadInitial(): Promise<void> {
    isLoading = true;
    render();
    try {
      if (useFixture()) {
        const saved = readFixtureRaid();
        if (saved && saved.units.length > 0) {
          state = createStateFromRaid(saved);
          hasSavedRaid = true;
        }
      } else {
        const res = await getMyRaid();
        if (res.raid && res.raid.units.length > 0) {
          state = createStateFromRaid(res.raid);
          hasSavedRaid = true;
        }
      }
    } catch (err) {
      const msg = err instanceof ApiRequestError ? err.message : 'Could not load existing raid.';
      errors = [msg];
    } finally {
      isLoading = false;
      render();
    }
  }

  void loadInitial();
  return root;
};
