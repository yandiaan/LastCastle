import { describe, expect, it } from 'vitest';
import {
  BUILTIN_DEFAULT_RAID,
  ENABLED_BOSSES,
  ENABLED_TRAITS,
  ENABLED_VILLAINS,
  validateRaid,
} from '../../../shared/daily';
import {
  RAID_BUDGET,
  RAID_MAX_BOSSES,
  RAID_MAX_UNITS,
  type TraitId,
  type UnitId,
} from '../../../shared/types';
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
  getRemainingBudget,
  getSpentBudget,
  moveUnit,
  removeUnit,
  selectUnit,
  toRaidSpec,
  toggleTrait,
} from './model';

describe('Raid editor model', () => {
  it('starts empty and tracks budget, counts, and selection', () => {
    const empty = createEmptyState();
    expect(empty.units).toHaveLength(0);
    expect(empty.selectedIndex).toBeNull();
    expect(getSpentBudget(empty)).toBe(0);
    expect(getRemainingBudget(empty)).toBe(RAID_BUDGET);
    expect(getBossCount(empty)).toBe(0);

    const s1 = addUnit(empty, 'goblin');
    expect(s1.units).toHaveLength(1);
    expect(s1.selectedIndex).toBe(0);
    expect(getSpentBudget(s1)).toBe(1);
    expect(validateRaid(toRaidSpec(s1))).toEqual([]);
  });

  it('enforces the 30-point budget limit for units and traits', () => {
    let state = createEmptyState();
    // 1 necromancer (12) + 4 skeletonBrute (16) = 28 pts
    state = addUnit(state, 'necromancer');
    for (let i = 0; i < 4; i++) {
      state = addUnit(state, 'skeletonBrute');
    }
    expect(getSpentBudget(state)).toBe(28);
    expect(getRemainingBudget(state)).toBe(2);

    // Ghost costs 3 -> blocked
    const ghostCheck = canAddUnit(state, 'ghost');
    expect(ghostCheck.allowed).toBe(false);
    if (!ghostCheck.allowed) {
      expect(ghostCheck.reason).toContain('3');
      expect(ghostCheck.reason).toContain('2');
    }
    expect(addUnit(state, 'ghost')).toBe(state);

    // Shielded (+2) fits on brute at index 1 -> 30 pts
    expect(canToggleTrait(state, 1, 'shielded')).toEqual({ allowed: true, active: false });
    state = toggleTrait(state, 1, 'shielded');
    expect(getSpentBudget(state)).toBe(30);

    // Now even a 1-pt goblin or 1-pt swift trait is blocked
    expect(canAddUnit(state, 'goblin').allowed).toBe(false);
    expect(canToggleTrait(state, 1, 'swift').allowed).toBe(false);

    // Removing an active trait is still allowed at full budget
    expect(canToggleTrait(state, 1, 'shielded')).toEqual({ allowed: true, active: true });
    state = toggleTrait(state, 1, 'shielded');
    expect(getSpentBudget(state)).toBe(28);
    expect(validateRaid(toRaidSpec(state))).toEqual([]);
  });

  it('enforces the 12-unit limit', () => {
    let state = createEmptyState();
    for (let i = 0; i < RAID_MAX_UNITS; i++) {
      state = addUnit(state, 'goblin');
    }
    expect(state.units).toHaveLength(RAID_MAX_UNITS);
    expect(getSpentBudget(state)).toBe(12);

    const check = canAddUnit(state, 'goblin');
    expect(check.allowed).toBe(false);
    if (!check.allowed) {
      expect(check.reason).toContain(String(RAID_MAX_UNITS));
    }
    expect(addUnit(state, 'goblin')).toBe(state);
    expect(validateRaid(toRaidSpec(state))).toEqual([]);
  });

  it('enforces the 1-boss limit', () => {
    const boss = ENABLED_BOSSES[0];
    expect(boss).toBeDefined();
    if (!boss) return;

    let state = createEmptyState();
    state = addUnit(state, boss);
    expect(getBossCount(state)).toBe(RAID_MAX_BOSSES);

    const check = canAddUnit(state, boss);
    expect(check.allowed).toBe(false);
    if (!check.allowed) {
      expect(check.reason.toLowerCase()).toContain('boss');
    }
    expect(addUnit(state, boss)).toBe(state);
    expect(validateRaid(toRaidSpec(state))).toEqual([]);
  });

  it('prevents traits on bosses', () => {
    const boss = ENABLED_BOSSES[0];
    if (!boss) return;

    const state = addUnit(createEmptyState(), boss);
    for (const trait of ENABLED_TRAITS) {
      const check = canToggleTrait(state, 0, trait);
      expect(check.allowed).toBe(false);
      if (!check.allowed) {
        expect(check.reason.toLowerCase()).toContain('boss');
      }
      expect(toggleTrait(state, 0, trait)).toBe(state);
    }
  });

  it('supports moving units left/right and removing units while keeping selection valid', () => {
    let state = createEmptyState();
    state = addUnit(state, 'goblin');
    state = addUnit(state, 'imp');
    state = addUnit(state, 'ghost');
    expect(state.selectedIndex).toBe(2);

    expect(canMoveUnit(state, 2, 1)).toBe(false);
    expect(canMoveUnit(state, 2, -1)).toBe(true);
    expect(canMoveUnit(state, 0, -1)).toBe(false);

    // Move ghost left: [goblin, ghost, imp], selected follows to 1
    state = moveUnit(state, 2, -1);
    expect(state.units.map((u) => u.unit)).toEqual(['goblin', 'ghost', 'imp']);
    expect(state.selectedIndex).toBe(1);

    // Move ghost right back to 2
    state = moveUnit(state, 1, 1);
    expect(state.units.map((u) => u.unit)).toEqual(['goblin', 'imp', 'ghost']);
    expect(state.selectedIndex).toBe(2);

    // Remove selected last unit -> selection clamps to new last (1)
    state = removeUnit(state, 2);
    expect(state.units.map((u) => u.unit)).toEqual(['goblin', 'imp']);
    expect(state.selectedIndex).toBe(1);

    // Select 0 and remove 0 -> selection stays at 0 (imp)
    state = selectUnit(state, 0);
    state = removeUnit(state, 0);
    expect(state.units.map((u) => u.unit)).toEqual(['imp']);
    expect(state.selectedIndex).toBe(0);

    // Remove final unit -> selection becomes null
    state = removeUnit(state, 0);
    expect(state.units).toHaveLength(0);
    expect(state.selectedIndex).toBeNull();
  });

  it('loads from an existing raid without mutating the source and formats summary', () => {
    const state = createStateFromRaid(BUILTIN_DEFAULT_RAID);
    expect(state.units).toHaveLength(BUILTIN_DEFAULT_RAID.units.length);
    expect(state.selectedIndex).toBe(0);
    expect(validateRaid(toRaidSpec(state))).toEqual([]);

    const unitNames: Record<UnitId, string> = {
      goblin: 'Goblin',
      wolfRider: 'Wolf Rider',
      imp: 'Imp',
      skeletonBrute: 'Skeleton Brute',
      orcShieldbearer: 'Orc Shieldbearer',
      ghost: 'Ghost',
      slime: 'Slime',
      darkPriest: 'Dark Priest',
      necromancer: 'Necromancer',
      ogreWarlord: 'Ogre Warlord',
    };
    const traitNames: Record<TraitId, string> = {
      swift: 'Swift',
      armored: 'Armored',
      shielded: 'Shielded',
      regenerating: 'Regen',
    };

    // Build a raid with duplicate unit+trait combos to check grouping
    let custom = createEmptyState();
    custom = addUnit(custom, 'goblin');
    custom = toggleTrait(custom, 0, 'swift');
    custom = addUnit(custom, 'goblin');
    custom = toggleTrait(custom, 1, 'swift');
    custom = addUnit(custom, 'necromancer');
    custom = addUnit(custom, 'goblin');
    custom = toggleTrait(custom, 3, 'swift');

    const summary = formatRaidSummary(
      toRaidSpec(custom),
      (u) => unitNames[u],
      (t) => traitNames[t],
    );
    expect(summary).toBe('3 x Goblin (Swift), 1 x Necromancer');
  });

  it('guarantees every non-empty raid produced by any valid model sequence passes validateRaid', () => {
    const palette = getEnabledPaletteUnits();
    expect(palette).toEqual([...ENABLED_VILLAINS, ...ENABLED_BOSSES]);

    // Deterministic pseudo-random fuzz over 200 action sequences
    let seed = 0x51a7c3;
    const nextInt = (max: number): number => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed % max;
    };

    for (let trial = 0; trial < 40; trial++) {
      let state = createEmptyState();
      for (let step = 0; step < 35; step++) {
        const op = nextInt(5);
        if (op === 0 || op === 1) {
          const unit = palette[nextInt(palette.length)];
          if (unit) state = addUnit(state, unit);
        } else if (op === 2 && state.units.length > 0) {
          const idx = nextInt(state.units.length);
          const trait = ENABLED_TRAITS[nextInt(ENABLED_TRAITS.length)];
          if (trait) state = toggleTrait(state, idx, trait);
        } else if (op === 3 && state.units.length > 0) {
          const idx = nextInt(state.units.length);
          const delta: -1 | 1 = nextInt(2) === 0 ? -1 : 1;
          state = moveUnit(state, idx, delta);
        } else if (op === 4 && state.units.length > 0) {
          const idx = nextInt(state.units.length);
          state = removeUnit(state, idx);
        }

        if (state.units.length > 0) {
          expect(validateRaid(toRaidSpec(state))).toEqual([]);
        }
      }
    }
  });
});
