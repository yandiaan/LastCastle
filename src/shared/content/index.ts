// Content data (A-01). Owned by Dev A; this is the Day 0 stub with the ids and costs
// Dev B needs for the daily generator and raid validation. Combat stats land with A-01.
import type { BossId, HeroId, ModifierId, TraitId, UnitId, VillainId } from '../types';

export const HERO_IDS: readonly HeroId[] = ['ranger', 'knight', 'rogue', 'frostMage', 'pyromancer', 'cleric'];

export const VILLAIN_IDS: readonly VillainId[] = [
  'goblin',
  'wolfRider',
  'imp',
  'skeletonBrute',
  'orcShieldbearer',
  'ghost',
  'slime',
  'darkPriest',
];

export const BOSS_IDS: readonly BossId[] = ['necromancer', 'ogreWarlord'];

export const TRAIT_IDS: readonly TraitId[] = ['swift', 'armored', 'shielded', 'regenerating'];

export const MODIFIER_IDS: readonly ModifierId[] = ['night', 'goldRush', 'swarm', 'ironTide', 'haste', 'blessing'];

export const HERO_COST: Record<HeroId, number> = {
  rogue: 50,
  ranger: 60,
  knight: 70,
  frostMage: 80,
  cleric: 80,
  pyromancer: 90,
};

/** Raid-cost points (PRD §2.4). Used by seeded wave budgets and Warlord raids. */
export const UNIT_RAID_COST: Record<UnitId, number> = {
  goblin: 1,
  wolfRider: 2,
  imp: 2,
  skeletonBrute: 4,
  orcShieldbearer: 4,
  ghost: 3,
  slime: 3,
  darkPriest: 4,
  necromancer: 12,
  ogreWarlord: 12,
};

export const TRAIT_RAID_COST: Record<TraitId, number> = {
  swift: 1,
  armored: 1,
  shielded: 2,
  regenerating: 1,
};

/** Tier gates: Should/Could content is excluded until Dev A ships it (PRD §5.1). */
export const MUST_HEROES: readonly HeroId[] = ['ranger', 'knight', 'frostMage', 'pyromancer'];
export const MUST_VILLAINS: readonly VillainId[] = ['goblin', 'wolfRider', 'imp', 'skeletonBrute', 'ghost'];
export const MUST_BOSSES: readonly BossId[] = ['necromancer'];
export const MUST_TRAITS: readonly TraitId[] = ['swift', 'shielded'];

export const isBoss = (unit: UnitId): unit is BossId => (BOSS_IDS as readonly string[]).includes(unit);
