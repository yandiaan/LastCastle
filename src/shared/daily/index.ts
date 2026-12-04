// Daily generator and raid validation (B-02).
// Pure and deterministic: same inputs -> deep-equal outputs. No Date, Math.random, or DOM/Node APIs.
import {
  BOSS_IDS,
  HERO_IDS,
  MODIFIER_IDS,
  MUST_BOSSES,
  MUST_HEROES,
  MUST_TRAITS,
  MUST_VILLAINS,
  TRAIT_IDS,
  TRAIT_RAID_COST,
  UNIT_RAID_COST,
  VILLAIN_IDS,
} from '../content';
import {
  RAID_BUDGET,
  RAID_MAX_BOSSES,
  RAID_MAX_UNITS,
  type BossId,
  type DailySpec,
  type DayKey,
  type HeroId,
  type RaidSpec,
  type SpawnSpec,
  type TraitId,
  type VillainId,
  type Warlord,
  type WaveSpec,
} from '../types';
import { createRng, type Rng } from './rng';

/** Day 1 of LAST CASTLE. `dayIndex` counts from here. */
export const LAUNCH_DAY: DayKey = '2026-12-04';

/** Enabled content pools; widen in one place when higher tiers ship. */
export const ENABLED_HEROES: readonly HeroId[] = HERO_IDS;
export const ENABLED_VILLAINS: readonly VillainId[] = MUST_VILLAINS;
export const ENABLED_BOSSES: readonly BossId[] = MUST_BOSSES;
export const ENABLED_TRAITS: readonly TraitId[] = MUST_TRAITS;

/** Regular-unit raid-cost budgets for waves 1-7 (wave 4 also adds 1 seeded boss). */
export const WAVE_BUDGETS: readonly number[] = [6, 9, 12, 16, 18, 22, 26];

const MAX_WAVE_UNITS = 20;
const BOSS_WAVE_NUMBER = 4;

const KNOWN_UNITS: ReadonlySet<string> = new Set<string>([...VILLAIN_IDS, ...BOSS_IDS]);
const KNOWN_BOSSES: ReadonlySet<string> = new Set<string>(BOSS_IDS);
const KNOWN_TRAITS: ReadonlySet<string> = new Set<string>(TRAIT_IDS);
const MUST_HERO_SET: ReadonlySet<HeroId> = new Set<HeroId>(MUST_HEROES);

// ---------------------------------------------------------------------------
// Seed and Gregorian calendar helpers (no Date API)
// ---------------------------------------------------------------------------

/** FNV-1a 32-bit hash of the day key. */
export const daySeed = (day: DayKey): number => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < day.length; i++) {
    hash ^= day.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
};

type ParsedDay = { year: number; month: number; day: number };

const isLeapYear = (year: number): boolean =>
  (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

const daysInMonth = (year: number, month: number): number => {
  const lengths = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return lengths[month - 1] ?? 0;
};

const parseDay = (dayKey: DayKey): ParsedDay => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey);
  if (match === null) {
    throw new Error(`Invalid DayKey format: "${dayKey}" (expected YYYY-MM-DD)`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const maxDay = daysInMonth(year, month);
  if (month < 1 || month > 12 || day < 1 || day > maxDay) {
    throw new Error(`Invalid calendar date: "${dayKey}"`);
  }
  return { year, month, day };
};

/** Exact days since 1970-01-01 (Howard Hinnant's civil-from/to-days algorithm). */
const daysFromCivil = (year: number, month: number, day: number): number => {
  const yr = month <= 2 ? year - 1 : year;
  const era = Math.floor(yr / 400);
  const yoe = yr - era * 400;
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
};

const LAUNCH_PARSED = parseDay(LAUNCH_DAY);
const LAUNCH_EPOCH_DAY = daysFromCivil(LAUNCH_PARSED.year, LAUNCH_PARSED.month, LAUNCH_PARSED.day);

const pad2 = (n: number): string => String(n).padStart(2, '0');
const pad4 = (n: number): string => String(n).padStart(4, '0');

export const dayIndexOf = (day: DayKey): number => {
  const parsed = parseDay(day);
  return daysFromCivil(parsed.year, parsed.month, parsed.day) - LAUNCH_EPOCH_DAY + 1;
};

export const nextDay = (day: DayKey): DayKey => {
  const parsed = parseDay(day);
  if (parsed.day < daysInMonth(parsed.year, parsed.month)) {
    return `${pad4(parsed.year)}-${pad2(parsed.month)}-${pad2(parsed.day + 1)}`;
  }
  if (parsed.month < 12) {
    return `${pad4(parsed.year)}-${pad2(parsed.month + 1)}-01`;
  }
  return `${pad4(parsed.year + 1)}-01-01`;
};

// ---------------------------------------------------------------------------
// Default raid and raid validation
// ---------------------------------------------------------------------------

/** Built-in fallback raid used when no Warlord is eligible and mods set no default. */
export const BUILTIN_DEFAULT_RAID: RaidSpec = {
  units: [
    { unit: 'skeletonBrute', traits: ['shielded'] }, // 4 + 2 = 6
    { unit: 'wolfRider', traits: ['swift'] }, // 2 + 1 = 3
    { unit: 'imp', traits: ['swift'] }, // 2 + 1 = 3
    { unit: 'necromancer', traits: [] }, // 12
    { unit: 'ghost', traits: [] }, // 3
    { unit: 'wolfRider', traits: [] }, // 2
    { unit: 'goblin', traits: [] }, // 1
  ],
};

export const raidCost = (spec: WaveSpec): number => {
  let total = 0;
  for (const spawn of spec.units) {
    if (KNOWN_UNITS.has(spawn.unit)) {
      total += UNIT_RAID_COST[spawn.unit];
    }
    for (const trait of spawn.traits) {
      if (KNOWN_TRAITS.has(trait)) {
        total += TRAIT_RAID_COST[trait];
      }
    }
  }
  return total;
};

export const validateRaid = (raid: RaidSpec): string[] => {
  const errors: string[] = [];

  if (raid.units.length === 0) {
    errors.push('Raid must include at least 1 unit.');
  }
  if (raid.units.length > RAID_MAX_UNITS) {
    errors.push(`Raid cannot exceed ${RAID_MAX_UNITS} units.`);
  }

  let bossCount = 0;
  let reportedBossTraits = false;

  for (const spawn of raid.units) {
    if (!KNOWN_UNITS.has(spawn.unit)) {
      errors.push(`Unknown unit: "${spawn.unit}".`);
    } else if (KNOWN_BOSSES.has(spawn.unit)) {
      bossCount += 1;
      if (spawn.traits.length > 0 && !reportedBossTraits) {
        errors.push('Bosses cannot have traits.');
        reportedBossTraits = true;
      }
    }

    const seenTraits = new Set<string>();
    for (const trait of spawn.traits) {
      if (!KNOWN_TRAITS.has(trait)) {
        errors.push(`Unknown trait: "${trait}".`);
      } else if (seenTraits.has(trait)) {
        errors.push(`Duplicate trait "${trait}" on ${spawn.unit}.`);
      } else {
        seenTraits.add(trait);
      }
    }
  }

  if (bossCount > RAID_MAX_BOSSES) {
    errors.push(`Raid cannot have more than ${RAID_MAX_BOSSES} boss.`);
  }

  const cost = raidCost(raid);
  if (cost > RAID_BUDGET) {
    errors.push(`Raid cost (${cost}) exceeds budget of ${RAID_BUDGET}.`);
  }

  return errors;
};

// ---------------------------------------------------------------------------
// Daily spec generation
// ---------------------------------------------------------------------------

export type BuildDailySpecInput = { day: DayKey; raid: RaidSpec; warlord?: Warlord };

const pickDailyHeroes = (rng: Rng): [HeroId, HeroId, HeroId, HeroId] => {
  const shuffled = rng.shuffle(ENABLED_HEROES);
  const selected = shuffled.slice(0, 4);
  const remaining = shuffled.slice(4);

  let mustCount = selected.filter((h) => MUST_HERO_SET.has(h)).length;
  if (mustCount < 2) {
    const spareMusts = remaining.filter((h) => MUST_HERO_SET.has(h));
    for (let i = selected.length - 1; i >= 0 && mustCount < 2; i--) {
      const current = selected[i];
      if (current !== undefined && !MUST_HERO_SET.has(current)) {
        const replacement = spareMusts.shift();
        if (replacement !== undefined) {
          selected[i] = replacement;
          mustCount += 1;
        }
      }
    }
  }

  const [h0, h1, h2, h3] = selected;
  if (h0 === undefined || h1 === undefined || h2 === undefined || h3 === undefined) {
    throw new Error('ENABLED_HEROES must contain at least 4 heroes');
  }
  return [h0, h1, h2, h3];
};

const villainWeight = (villain: VillainId, waveNumber: number): number => {
  if (waveNumber === 1) {
    if (villain === 'goblin') return 6;
    if (villain === 'wolfRider') return 4;
    return 1;
  }
  if (waveNumber === 2) {
    if (villain === 'goblin') return 5;
    if (villain === 'wolfRider') return 4;
    if (villain === 'imp') return 3;
    return 2;
  }
  if (waveNumber === 3) {
    if (villain === 'goblin' || villain === 'wolfRider' || villain === 'imp') return 3;
    if (villain === 'ghost' || villain === 'skeletonBrute') return 3;
    return 2;
  }
  if (villain === 'goblin') return 2;
  if (villain === 'skeletonBrute') return 4;
  return 3;
};

const traitChancePercent = (waveNumber: number): number => {
  if (waveNumber <= 2) return 0;
  if (waveNumber === 3) return 15;
  if (waveNumber === 4) return 25;
  if (waveNumber === 5) return 35;
  if (waveNumber === 6) return 45;
  return 55;
};

const pickWeightedVillain = (
  rng: Rng,
  candidates: readonly VillainId[],
  waveNumber: number
): VillainId => {
  let totalWeight = 0;
  for (const v of candidates) {
    totalWeight += villainWeight(v, waveNumber);
  }
  let roll = rng.nextInt(totalWeight);
  for (const v of candidates) {
    const w = villainWeight(v, waveNumber);
    if (roll < w) {
      return v;
    }
    roll -= w;
  }
  return rng.pick(candidates);
};

const generateWave = (
  rng: Rng,
  waveNumber: number,
  budget: number,
  includeBoss: boolean
): WaveSpec => {
  const maxRegularUnits = includeBoss ? MAX_WAVE_UNITS - 1 : MAX_WAVE_UNITS;
  const eligible = ENABLED_VILLAINS.filter((v) => {
    if (v === 'imp' && waveNumber < 2) return false;
    if (v === 'ghost' && waveNumber < 3) return false;
    return true;
  });

  const units: SpawnSpec[] = [];
  let remaining = budget;
  const traitPct = traitChancePercent(waveNumber);

  while (remaining > 0 && units.length < maxRegularUnits) {
    const slotsLeft = maxRegularUnits - units.length;
    const minNeededCost = remaining > slotsLeft ? Math.ceil(remaining / slotsLeft) : 1;

    const affordable = eligible.filter((v) => UNIT_RAID_COST[v] <= remaining);
    if (affordable.length === 0) {
      break;
    }

    const paced = affordable.filter((v) => UNIT_RAID_COST[v] >= minNeededCost);
    const pool = paced.length > 0 ? paced : affordable;
    const unit = pickWeightedVillain(rng, pool, waveNumber);

    remaining -= UNIT_RAID_COST[unit];
    const traits: TraitId[] = [];

    if (traitPct > 0 && ENABLED_TRAITS.length > 0 && rng.chance(traitPct, 100)) {
      const affordableTraits = ENABLED_TRAITS.filter((t) => TRAIT_RAID_COST[t] <= remaining);
      if (affordableTraits.length > 0) {
        const trait = rng.pick(affordableTraits);
        traits.push(trait);
        remaining -= TRAIT_RAID_COST[trait];
      }
    }

    units.push({ unit, traits });
  }

  // If unit cap was reached with > 1 point unspent on a trait-eligible wave, top up with traits.
  if (remaining > 1 && traitPct > 0 && ENABLED_TRAITS.length > 0) {
    for (const spawn of units) {
      if (remaining <= 1) break;
      const availableTraits = ENABLED_TRAITS.filter(
        (t) => !spawn.traits.includes(t) && TRAIT_RAID_COST[t] <= remaining
      );
      if (availableTraits.length > 0) {
        const trait = rng.pick(availableTraits);
        spawn.traits.push(trait);
        remaining -= TRAIT_RAID_COST[trait];
      }
    }
  }

  if (includeBoss) {
    const boss = rng.pick(ENABLED_BOSSES);
    const insertAt = Math.floor(units.length / 2);
    units.splice(insertAt, 0, { unit: boss, traits: [] });
  }

  return { units };
};

export const buildDailySpec = (input: BuildDailySpecInput): DailySpec => {
  const seed = daySeed(input.day);
  const rng = createRng(seed);
  const heroes = pickDailyHeroes(rng);
  const modifier = rng.pick(MODIFIER_IDS);

  const waves: WaveSpec[] = WAVE_BUDGETS.map((budget, index) => {
    const waveNumber = index + 1;
    return generateWave(rng, waveNumber, budget, waveNumber === BOSS_WAVE_NUMBER);
  });

  waves.push(input.raid);

  return {
    day: input.day,
    dayIndex: dayIndexOf(input.day),
    seed,
    heroes,
    modifier,
    waves,
    raid: input.raid,
    ...(input.warlord !== undefined ? { warlord: input.warlord } : {}),
  };
};
