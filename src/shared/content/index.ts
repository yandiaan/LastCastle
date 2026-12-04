// Content data (A-01). Owned by Dev A.
import { TICKS_PER_SECOND } from '../types';
import type {
  BossId, FusedHeroId, HeroId, ModifierId, SpawnSpec, TraitId, UnitId, VillainId,
} from '../types';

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

export const isBoss = (unit: UnitId): unit is BossId => BOSS_IDS.some((boss) => boss === unit);

export const raidCost = ({ unit, traits }: SpawnSpec): number =>
  traits.reduce((cost, trait) => cost + TRAIT_RAID_COST[trait], UNIT_RAID_COST[unit]);

/** Distances are in milli-tiles and percentages are in basis points. */
export type HeroCombatStats = Readonly<{
  damageType: 'physical' | 'magic' | 'support';
  damage: number;
  attackIntervalTicks: number;
  range: number;
  targetsAir: boolean;
  arrows?: number;
  cleaveRadius?: number;
  aoeRadius?: number;
  slow?: { bp: number; durationTicks: number; radius?: number };
  /** Burn damage ignores armor. */
  burn?: { damagePerSecond: number; durationTicks: number };
  auraAttackSpeedBp?: number;
  extraGoldPerKill?: number;
  piercesPhysicalImmunity?: boolean;
  chainJumps?: number;
  chainRange?: number;
  castleHeal?: { hpPerWave: number; maxPerRun: number };
}>;

type HeroStats = Readonly<{
  name: string;
  cost: number;
  promotedName: string;
  promoteCost: number;
  base: HeroCombatStats;
  promoted: HeroCombatStats;
}>;

const heroStats = (
  hero: HeroId,
  name: string,
  promotedName: string,
  base: HeroCombatStats,
  upgrades: Partial<HeroCombatStats>,
): HeroStats => ({
  name,
  cost: HERO_COST[hero],
  promotedName,
  promoteCost: Math.round((6 * HERO_COST[hero]) / 5),
  base,
  promoted: { ...base, ...upgrades },
});

export const HERO_STATS: Readonly<Record<HeroId, HeroStats>> = {
  rogue: heroStats('rogue', 'Rogue', 'Shadowblade', {
    damageType: 'physical', damage: 5, attackIntervalTicks: 21, range: 2500, targetsAir: true,
    extraGoldPerKill: 2,
  }, { damage: 7, extraGoldPerKill: 4 }),
  ranger: heroStats('ranger', 'Ranger', 'Veteran Ranger', {
    damageType: 'physical', damage: 8, attackIntervalTicks: 18, range: 3500, targetsAir: true,
    arrows: 1,
  }, { arrows: 2 }),
  knight: heroStats('knight', 'Knight', 'Champion', {
    damageType: 'physical', damage: 14, attackIntervalTicks: 30, range: 1200, targetsAir: false,
    cleaveRadius: 1200,
  }, { damage: 20, range: 1500, cleaveRadius: 1500 }),
  frostMage: heroStats('frostMage', 'Frost Mage', 'Archmage', {
    damageType: 'magic', damage: 4, attackIntervalTicks: 30, range: 3000, targetsAir: true,
    slow: { bp: 3500, durationTicks: 45 },
  }, { damage: 6, slow: { bp: 3500, durationTicks: 45, radius: 1000 } }),
  cleric: heroStats('cleric', 'Cleric', 'High Cleric', {
    damageType: 'support', damage: 0, attackIntervalTicks: 0, range: 0, targetsAir: false,
    auraAttackSpeedBp: 2500,
  }, { auraAttackSpeedBp: 4000 }),
  pyromancer: heroStats('pyromancer', 'Pyromancer', 'Flamecaller', {
    damageType: 'magic', damage: 10, attackIntervalTicks: 42, range: 3000, targetsAir: true,
    aoeRadius: 1000, burn: { damagePerSecond: 3, durationTicks: 90 },
  }, { damage: 14, burn: { damagePerSecond: 5, durationTicks: 90 } }),
};

export const FUSION_FEE = 60;

export const FUSION_RECIPES: Readonly<Record<FusedHeroId, readonly [HeroId, HeroId]>> = {
  flameArcher: ['ranger', 'pyromancer'],
  paladin: ['knight', 'cleric'],
  stormSage: ['frostMage', 'pyromancer'],
  shadowHunter: ['rogue', 'ranger'],
};

// PRD §2.4 specifies fused effects. The other combat values are initial balance values.
export const FUSED_HERO_STATS: Readonly<Record<FusedHeroId, HeroCombatStats & { name: string }>> = {
  flameArcher: {
    name: 'Flame Archer', damageType: 'physical', damage: 16, attackIntervalTicks: 18,
    range: 4000, targetsAir: true, burn: { damagePerSecond: 5, durationTicks: 90 },
  },
  paladin: {
    name: 'Paladin', damageType: 'physical', damage: 26, attackIntervalTicks: 30, range: 1500,
    targetsAir: false, cleaveRadius: 1500, auraAttackSpeedBp: 4000,
    castleHeal: { hpPerWave: 1, maxPerRun: 3 },
  },
  stormSage: {
    name: 'Storm Sage', damageType: 'magic', damage: 12, attackIntervalTicks: 30, range: 3000,
    targetsAir: true, chainJumps: 4, chainRange: 1500,
  },
  shadowHunter: {
    name: 'Shadow Hunter', damageType: 'physical', damage: 14, attackIntervalTicks: 18,
    range: 3500, targetsAir: true, piercesPhysicalImmunity: true, extraGoldPerKill: 6,
  },
};

type VillainStats = Readonly<{
  hp: number;
  /** Milli-tiles per second. Keep fractional movement as an integer remainder per tick. */
  speedPerSecond: number;
  armor: number;
  bounty: number;
  flying: boolean;
  physicalImmune: boolean;
  leakDamage: number;
  split?: { count: number; hp: number };
  heal?: { radius: number; hpPerSecond: number };
  summon?: { unit: UnitId; intervalTicks: number };
  stomp?: { radius: number; stunTicks: number; intervalTicks: number };
}>;

export const VILLAIN_STATS: Readonly<Record<UnitId, VillainStats>> = {
  goblin: {
    hp: 30, speedPerSecond: 1000, armor: 0, bounty: 3, flying: false, physicalImmune: false, leakDamage: 1,
  },
  wolfRider: {
    hp: 45, speedPerSecond: 1800, armor: 0, bounty: 5, flying: false, physicalImmune: false, leakDamage: 1,
  },
  imp: {
    hp: 25, speedPerSecond: 1300, armor: 0, bounty: 4, flying: true, physicalImmune: false, leakDamage: 1,
  },
  skeletonBrute: {
    hp: 160, speedPerSecond: 600, armor: 2, bounty: 10, flying: false, physicalImmune: false, leakDamage: 2,
  },
  orcShieldbearer: {
    hp: 110, speedPerSecond: 800, armor: 5, bounty: 8, flying: false, physicalImmune: false, leakDamage: 2,
  },
  ghost: {
    hp: 70, speedPerSecond: 1000, armor: 0, bounty: 7, flying: false, physicalImmune: true, leakDamage: 1,
  },
  slime: {
    hp: 60, speedPerSecond: 900, armor: 0, bounty: 6, flying: false, physicalImmune: false, leakDamage: 1,
    split: { count: 2, hp: 20 },
  },
  darkPriest: {
    hp: 80, speedPerSecond: 800, armor: 0, bounty: 9, flying: false, physicalImmune: false, leakDamage: 1,
    heal: { radius: 1500, hpPerSecond: 5 },
  },
  necromancer: {
    hp: 900, speedPerSecond: 500, armor: 1, bounty: 50, flying: false, physicalImmune: false, leakDamage: 5,
    summon: { unit: 'goblin', intervalTicks: 4 * TICKS_PER_SECOND },
  },
  ogreWarlord: {
    hp: 1400, speedPerSecond: 450, armor: 4, bounty: 60, flying: false, physicalImmune: false, leakDamage: 5,
    stomp: { radius: 1500, stunTicks: TICKS_PER_SECOND, intervalTicks: 6 * TICKS_PER_SECOND },
  },
};

/** Multipliers use 10,000 basis points for an unchanged value. */
export const TRAIT_EFFECTS = {
  swift: { speedBp: 14_000 },
  armored: { bonusArmor: 3 },
  shielded: { shieldHp: 40 },
  regenerating: { regenMaxHpBpPerSecond: 200 },
} as const satisfies Record<TraitId, object>;

export const MODIFIER_EFFECTS = {
  night: { rangeBp: 8000 },
  goldRush: { bountyBp: 13_000 },
  swarm: { countBp: 14_000, hpBp: 7000 },
  ironTide: { bonusArmor: 1 },
  haste: { speedBp: 12_000, extraWaveGold: 25 },
  blessing: { extraStartingGold: 40 },
} as const satisfies Record<ModifierId, object>;

export const STARTING_GOLD = 120;
export const BUILD_PHASE_TICKS = 15 * TICKS_PER_SECOND;
export const EARLY_START_GOLD_PER_SECOND = 5;
export const EARLY_START_MAX_GOLD = 40;
export const WAVE_BONUS_BASE_GOLD = 20;
export const WAVE_BONUS_GOLD_PER_WAVE = 5;
export const SELL_REFUND_BP = 7000;
