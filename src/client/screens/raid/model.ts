// Pure state & rule logic for Forge Your Raid (B-10).
// No DOM, no network, no randomness — every transition preserves validateRaid invariants
// (except the empty-raid starting state before the player adds their first unit).

import {
  TRAIT_RAID_COST,
  UNIT_RAID_COST,
  isBoss,
} from '../../../shared/content';
import {
  ENABLED_BOSSES,
  ENABLED_TRAITS,
  ENABLED_VILLAINS,
  raidCost,
} from '../../../shared/daily';
import {
  RAID_BUDGET,
  RAID_MAX_BOSSES,
  RAID_MAX_UNITS,
  type RaidSpec,
  type SpawnSpec,
  type TraitId,
  type UnitId,
} from '../../../shared/types';

export type RaidEditorState = {
  readonly units: readonly SpawnSpec[];
  readonly selectedIndex: number | null;
};

export type ActionCheck =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly reason: string };

export type TraitCheck =
  | { readonly allowed: true; readonly active: boolean }
  | { readonly allowed: false; readonly active: boolean; readonly reason: string };

const ENABLED_UNIT_SET: ReadonlySet<UnitId> = new Set<UnitId>([
  ...ENABLED_VILLAINS,
  ...ENABLED_BOSSES,
]);

const ENABLED_TRAIT_SET: ReadonlySet<TraitId> = new Set<TraitId>(ENABLED_TRAITS);

export const getEnabledPaletteUnits = (): readonly UnitId[] => [
  ...ENABLED_VILLAINS,
  ...ENABLED_BOSSES,
];

export const createEmptyState = (): RaidEditorState => ({
  units: [],
  selectedIndex: null,
});

export const createStateFromRaid = (raid: RaidSpec | null): RaidEditorState => {
  if (!raid || raid.units.length === 0) {
    return createEmptyState();
  }
  const units: SpawnSpec[] = raid.units.map((spawn) => ({
    unit: spawn.unit,
    traits: [...spawn.traits],
  }));
  return {
    units,
    selectedIndex: 0,
  };
};

export const toRaidSpec = (state: RaidEditorState): RaidSpec => ({
  units: state.units.map((spawn) => ({
    unit: spawn.unit,
    traits: [...spawn.traits],
  })),
});

export const getSpawnCost = (spawn: SpawnSpec): number => {
  let total = UNIT_RAID_COST[spawn.unit];
  for (const trait of spawn.traits) {
    total += TRAIT_RAID_COST[trait];
  }
  return total;
};

export const getSpentBudget = (state: RaidEditorState): number =>
  raidCost({ units: [...state.units] });

export const getRemainingBudget = (state: RaidEditorState): number =>
  RAID_BUDGET - getSpentBudget(state);

export const getBossCount = (state: RaidEditorState): number => {
  let count = 0;
  for (const spawn of state.units) {
    if (isBoss(spawn.unit)) {
      count += 1;
    }
  }
  return count;
};

export const canAddUnit = (state: RaidEditorState, unit: UnitId): ActionCheck => {
  if (!ENABLED_UNIT_SET.has(unit)) {
    return { allowed: false, reason: 'Unit is not enabled.' };
  }
  if (state.units.length >= RAID_MAX_UNITS) {
    return { allowed: false, reason: `Max ${RAID_MAX_UNITS} units reached.` };
  }
  if (isBoss(unit) && getBossCount(state) >= RAID_MAX_BOSSES) {
    return { allowed: false, reason: `Max ${RAID_MAX_BOSSES} boss per raid.` };
  }
  const cost = UNIT_RAID_COST[unit];
  const remaining = getRemainingBudget(state);
  if (cost > remaining) {
    return {
      allowed: false,
      reason: `Costs ${cost} pts (${Math.max(0, remaining)} left).`,
    };
  }
  return { allowed: true };
};

export const addUnit = (state: RaidEditorState, unit: UnitId): RaidEditorState => {
  if (!canAddUnit(state, unit).allowed) {
    return state;
  }
  const nextUnits: readonly SpawnSpec[] = [...state.units, { unit, traits: [] }];
  return {
    units: nextUnits,
    selectedIndex: nextUnits.length - 1,
  };
};

export const selectUnit = (
  state: RaidEditorState,
  index: number | null,
): RaidEditorState => {
  if (index === null) {
    return state.selectedIndex === null ? state : { ...state, selectedIndex: null };
  }
  if (index < 0 || index >= state.units.length) {
    return state;
  }
  return state.selectedIndex === index ? state : { ...state, selectedIndex: index };
};

export const removeUnit = (state: RaidEditorState, index: number): RaidEditorState => {
  if (index < 0 || index >= state.units.length) {
    return state;
  }
  const nextUnits = state.units.filter((_, i) => i !== index);
  let nextSelected: number | null = state.selectedIndex;
  if (nextUnits.length === 0) {
    nextSelected = null;
  } else if (nextSelected !== null) {
    if (nextSelected === index) {
      nextSelected = Math.min(index, nextUnits.length - 1);
    } else if (nextSelected > index) {
      nextSelected -= 1;
    }
  }
  return {
    units: nextUnits,
    selectedIndex: nextSelected,
  };
};

export const canMoveUnit = (
  state: RaidEditorState,
  index: number,
  delta: -1 | 1,
): boolean => {
  const target = index + delta;
  return index >= 0 && index < state.units.length && target >= 0 && target < state.units.length;
};

export const moveUnit = (
  state: RaidEditorState,
  index: number,
  delta: -1 | 1,
): RaidEditorState => {
  if (!canMoveUnit(state, index, delta)) {
    return state;
  }
  const target = index + delta;
  const nextUnits = [...state.units];
  const current = nextUnits[index];
  const swapped = nextUnits[target];
  if (current === undefined || swapped === undefined) {
    return state;
  }
  nextUnits[index] = swapped;
  nextUnits[target] = current;

  let nextSelected = state.selectedIndex;
  if (nextSelected === index) {
    nextSelected = target;
  } else if (nextSelected === target) {
    nextSelected = index;
  }

  return {
    units: nextUnits,
    selectedIndex: nextSelected,
  };
};

export const canToggleTrait = (
  state: RaidEditorState,
  index: number,
  trait: TraitId,
): TraitCheck => {
  const spawn = state.units[index];
  if (!spawn) {
    return { allowed: false, active: false, reason: 'Select a unit first.' };
  }
  if (!ENABLED_TRAIT_SET.has(trait)) {
    return { allowed: false, active: false, reason: 'Trait is not enabled.' };
  }
  if (isBoss(spawn.unit)) {
    return { allowed: false, active: false, reason: 'Bosses cannot have traits.' };
  }
  const active = spawn.traits.includes(trait);
  if (active) {
    return { allowed: true, active: true };
  }
  const cost = TRAIT_RAID_COST[trait];
  const remaining = getRemainingBudget(state);
  if (cost > remaining) {
    return {
      allowed: false,
      active: false,
      reason: `Costs +${cost} pts (${Math.max(0, remaining)} left).`,
    };
  }
  return { allowed: true, active: false };
};

const sortTraits = (traits: readonly TraitId[]): TraitId[] =>
  [...traits].sort((a, b) => ENABLED_TRAITS.indexOf(a) - ENABLED_TRAITS.indexOf(b));

export const toggleTrait = (
  state: RaidEditorState,
  index: number,
  trait: TraitId,
): RaidEditorState => {
  const check = canToggleTrait(state, index, trait);
  if (!check.allowed) {
    return state;
  }
  const spawn = state.units[index];
  if (!spawn) {
    return state;
  }
  const nextTraits = check.active
    ? spawn.traits.filter((t) => t !== trait)
    : sortTraits([...spawn.traits, trait]);

  const nextUnits = state.units.map((item, i) =>
    i === index ? { unit: item.unit, traits: nextTraits } : item,
  );
  return {
    ...state,
    units: nextUnits,
  };
};

export type SummaryGroup = {
  readonly unit: UnitId;
  readonly traits: readonly TraitId[];
  readonly count: number;
  readonly groupCost: number;
};

export const groupRaidUnits = (raid: RaidSpec): readonly SummaryGroup[] => {
  const groups: {
    key: string;
    unit: UnitId;
    traits: readonly TraitId[];
    count: number;
    unitCost: number;
  }[] = [];
  const indexByKey = new Map<string, number>();

  for (const spawn of raid.units) {
    const orderedTraits = sortTraits(spawn.traits);
    const key = `${spawn.unit}|${orderedTraits.join(',')}`;
    const existingIdx = indexByKey.get(key);
    if (existingIdx !== undefined) {
      const existing = groups[existingIdx];
      if (existing) {
        existing.count += 1;
      }
    } else {
      indexByKey.set(key, groups.length);
      groups.push({
        key,
        unit: spawn.unit,
        traits: orderedTraits,
        count: 1,
        unitCost: getSpawnCost(spawn),
      });
    }
  }

  return groups.map((g) => ({
    unit: g.unit,
    traits: g.traits,
    count: g.count,
    groupCost: g.unitCost * g.count,
  }));
};

export const formatRaidSummary = (
  raid: RaidSpec,
  unitLabel: (id: UnitId) => string,
  traitLabel: (id: TraitId) => string,
): string => {
  if (raid.units.length === 0) {
    return 'No units placed yet.';
  }
  return groupRaidUnits(raid)
    .map((group) => {
      const base = `${group.count} x ${unitLabel(group.unit)}`;
      if (group.traits.length === 0) {
        return base;
      }
      const traitText = group.traits.map(traitLabel).join(', ');
      return `${base} (${traitText})`;
    })
    .join(', ');
};
