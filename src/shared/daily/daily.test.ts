import { describe, expect, it } from 'vitest';
import {
  MODIFIER_IDS,
  MUST_BOSSES,
  MUST_HEROES,
  MUST_TRAITS,
  MUST_VILLAINS,
  UNIT_RAID_COST,
  isBoss,
} from '../content';
import { RAID_BUDGET, RAID_MAX_BOSSES, RAID_MAX_UNITS, WAVE_COUNT, type RaidSpec } from '../types';
import {
  BUILTIN_DEFAULT_RAID,
  ENABLED_BOSSES,
  ENABLED_HEROES,
  ENABLED_TRAITS,
  ENABLED_VILLAINS,
  LAUNCH_DAY,
  WAVE_BUDGETS,
  buildDailySpec,
  dayIndexOf,
  daySeed,
  nextDay,
  raidCost,
  validateRaid,
} from './index';
import { createRng } from './rng';

describe('daily rng', () => {
  it('produces identical sequences for the same seed', () => {
    const a = createRng(123456);
    const b = createRng(123456);
    const seqA = Array.from({ length: 20 }, () => a.nextUint32());
    const seqB = Array.from({ length: 20 }, () => b.nextUint32());
    expect(seqA).toEqual(seqB);
  });
});

describe('daySeed, dayIndexOf, and nextDay', () => {
  it('hashes 2026-12-04 to the expected FNV-1a 32-bit value', () => {
    expect(daySeed('2026-12-04')).toBe(0xb81ed1b0);
    expect(daySeed('2026-12-04')).toBe(3089027504);
  });

  it('computes dayIndexOf starting at 1 on LAUNCH_DAY', () => {
    expect(LAUNCH_DAY).toBe('2026-12-04');
    expect(dayIndexOf('2026-12-04')).toBe(1);
    expect(dayIndexOf('2026-12-05')).toBe(2);
    expect(dayIndexOf('2027-12-04')).toBe(366);
  });

  it('advances nextDay across month, year, and leap-year boundaries', () => {
    expect(nextDay('2026-12-31')).toBe('2027-01-01');
    expect(nextDay('2027-02-28')).toBe('2027-03-01');
    expect(nextDay('2027-12-31')).toBe('2028-01-01');
    expect(nextDay('2028-02-28')).toBe('2028-02-29');
    expect(nextDay('2028-02-29')).toBe('2028-03-01');
    expect(nextDay('2028-04-30')).toBe('2028-05-01');
  });

  it('keeps dayIndexOf strictly consecutive with nextDay across a leap year', () => {
    let day = '2027-12-30';
    let expected = dayIndexOf(day);
    for (let i = 0; i < 400; i++) {
      expect(dayIndexOf(day)).toBe(expected);
      day = nextDay(day);
      expected += 1;
    }
  });
});

describe('buildDailySpec', () => {
  it('returns deep-equal specs for the same day and inputs', () => {
    const a = buildDailySpec({ day: '2026-12-04', raid: BUILTIN_DEFAULT_RAID });
    const b = buildDailySpec({ day: '2026-12-04', raid: BUILTIN_DEFAULT_RAID });
    expect(a).toEqual(b);
    expect('warlord' in a).toBe(false);
  });

  it('copies warlord through only when provided', () => {
    const warlord = { userId: 't2_abc', username: 'iron_duke', day: '2026-12-04' };
    const withWarlord = buildDailySpec({
      day: '2026-12-05',
      raid: BUILTIN_DEFAULT_RAID,
      warlord,
    });
    expect(withWarlord.warlord).toEqual(warlord);

    const withoutWarlord = buildDailySpec({
      day: '2026-12-05',
      raid: BUILTIN_DEFAULT_RAID,
    });
    expect('warlord' in withoutWarlord).toBe(false);
  });

  it('produces valid specs for 365 consecutive days from 2026-12-04', () => {
    const enabledHeroSet = new Set<string>(ENABLED_HEROES);
    const mustHeroSet = new Set<string>(MUST_HEROES);
    const enabledVillainSet = new Set<string>(ENABLED_VILLAINS);
    const enabledBossSet = new Set<string>(ENABLED_BOSSES);
    const enabledTraitSet = new Set<string>(ENABLED_TRAITS);
    const modifierSet = new Set<string>(MODIFIER_IDS);

    let day = LAUNCH_DAY;
    for (let offset = 0; offset < 365; offset++) {
      const spec = buildDailySpec({ day, raid: BUILTIN_DEFAULT_RAID });

      expect(spec.day).toBe(day);
      expect(spec.dayIndex).toBe(offset + 1);
      expect(spec.seed).toBe(daySeed(day));
      expect(modifierSet.has(spec.modifier)).toBe(true);

      // 4 distinct enabled heroes, at least 2 from MUST_HEROES
      expect(spec.heroes).toHaveLength(4);
      expect(new Set(spec.heroes).size).toBe(4);
      for (const hero of spec.heroes) {
        expect(enabledHeroSet.has(hero)).toBe(true);
      }
      const mustHeroCount = spec.heroes.filter((h) => mustHeroSet.has(h)).length;
      expect(mustHeroCount).toBeGreaterThanOrEqual(2);

      // 8 waves total, wave 8 is the raid
      expect(spec.waves).toHaveLength(WAVE_COUNT);
      expect(spec.waves[WAVE_COUNT - 1]).toEqual(BUILTIN_DEFAULT_RAID);
      expect(spec.raid).toEqual(BUILTIN_DEFAULT_RAID);

      // Waves 1-7 invariants
      for (let i = 0; i < 7; i++) {
        const wave = spec.waves[i];
        const targetBudget = WAVE_BUDGETS[i];
        expect(wave).toBeDefined();
        expect(targetBudget).toBeDefined();
        if (wave === undefined || targetBudget === undefined) continue;

        const waveNumber = i + 1;
        expect(wave.units.length).toBeGreaterThan(0);
        expect(wave.units.length).toBeLessThanOrEqual(20);

        const bosses = wave.units.filter((u) => isBoss(u.unit));
        if (waveNumber === 4) {
          expect(bosses).toHaveLength(1);
          const boss = bosses[0];
          expect(boss).toBeDefined();
          if (boss !== undefined) {
            expect(enabledBossSet.has(boss.unit)).toBe(true);
            expect(boss.traits).toHaveLength(0);
            const expectedTotal = targetBudget + UNIT_RAID_COST[boss.unit];
            const cost = raidCost(wave);
            expect(cost).toBeLessThanOrEqual(expectedTotal);
            expect(cost).toBeGreaterThanOrEqual(expectedTotal - 1);
          }
        } else {
          expect(bosses).toHaveLength(0);
          const cost = raidCost(wave);
          expect(cost).toBeLessThanOrEqual(targetBudget);
          expect(cost).toBeGreaterThanOrEqual(targetBudget - 1);
        }

        for (const spawn of wave.units) {
          if (isBoss(spawn.unit)) {
            expect(enabledBossSet.has(spawn.unit)).toBe(true);
            expect(spawn.traits).toHaveLength(0);
          } else {
            expect(enabledVillainSet.has(spawn.unit)).toBe(true);
          }

          if (waveNumber < 2) {
            expect(spawn.unit).not.toBe('imp');
          }
          if (waveNumber < 3) {
            expect(spawn.unit).not.toBe('ghost');
            expect(spawn.traits).toHaveLength(0);
          }

          const seenTraits = new Set<string>();
          for (const trait of spawn.traits) {
            expect(enabledTraitSet.has(trait)).toBe(true);
            expect(seenTraits.has(trait)).toBe(false);
            seenTraits.add(trait);
          }
        }
      }

      day = nextDay(day);
    }
  }, 30_000);
});

describe('BUILTIN_DEFAULT_RAID and validateRaid', () => {
  it('accepts BUILTIN_DEFAULT_RAID and confirms Must-tier composition', () => {
    expect(validateRaid(BUILTIN_DEFAULT_RAID)).toEqual([]);
    expect(raidCost(BUILTIN_DEFAULT_RAID)).toBeLessThanOrEqual(RAID_BUDGET);
    expect(BUILTIN_DEFAULT_RAID.units.length).toBeLessThanOrEqual(RAID_MAX_UNITS);

    const bosses = BUILTIN_DEFAULT_RAID.units.filter((u) => isBoss(u.unit));
    expect(bosses).toHaveLength(1);
    expect(bosses[0]?.unit).toBe('necromancer');

    const mustVillainSet = new Set<string>(MUST_VILLAINS);
    const mustBossSet = new Set<string>(MUST_BOSSES);
    const mustTraitSet = new Set<string>(MUST_TRAITS);
    for (const spawn of BUILTIN_DEFAULT_RAID.units) {
      if (isBoss(spawn.unit)) {
        expect(mustBossSet.has(spawn.unit)).toBe(true);
      } else {
        expect(mustVillainSet.has(spawn.unit)).toBe(true);
      }
      for (const trait of spawn.traits) {
        expect(mustTraitSet.has(trait)).toBe(true);
      }
    }
  });

  it('accepts raids containing Should/Could content ids', () => {
    const raid: RaidSpec = {
      units: [
        { unit: 'ogreWarlord', traits: [] }, // 12
        { unit: 'orcShieldbearer', traits: ['armored'] }, // 5
        { unit: 'slime', traits: ['regenerating'] }, // 4
        { unit: 'darkPriest', traits: [] }, // 4
      ],
    };
    expect(raidCost(raid)).toBe(25);
    expect(validateRaid(raid)).toEqual([]);
  });

  it('rejects an empty raid', () => {
    const errors = validateRaid({ units: [] });
    expect(errors.length).toBeGreaterThan(0);
  });

  it('rejects a raid exceeding RAID_BUDGET', () => {
    const raid: RaidSpec = {
      units: [
        { unit: 'necromancer', traits: [] }, // 12
        { unit: 'skeletonBrute', traits: ['shielded'] }, // 6
        { unit: 'skeletonBrute', traits: ['shielded'] }, // 6
        { unit: 'skeletonBrute', traits: ['shielded'] }, // 6
        { unit: 'goblin', traits: [] }, // 1 -> total 31
      ],
    };
    expect(raidCost(raid)).toBe(RAID_BUDGET + 1);
    const errors = validateRaid(raid);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('rejects a raid exceeding RAID_MAX_UNITS', () => {
    const raid: RaidSpec = {
      units: Array.from({ length: RAID_MAX_UNITS + 1 }, () => ({ unit: 'goblin', traits: [] })),
    };
    expect(raidCost(raid)).toBeLessThanOrEqual(RAID_BUDGET);
    const errors = validateRaid(raid);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('rejects a raid exceeding RAID_MAX_BOSSES', () => {
    const raid: RaidSpec = {
      units: [
        { unit: 'necromancer', traits: [] },
        { unit: 'necromancer', traits: [] },
      ],
    };
    expect(raidCost(raid)).toBe(24);
    expect(RAID_MAX_BOSSES).toBe(1);
    const errors = validateRaid(raid);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('rejects unknown unit ids', () => {
    const raid: RaidSpec = JSON.parse('{"units":[{"unit":"dragon","traits":[]}]}');
    const errors = validateRaid(raid);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('rejects unknown trait ids', () => {
    const raid: RaidSpec = JSON.parse('{"units":[{"unit":"goblin","traits":["invisible"]}]}');
    const errors = validateRaid(raid);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('rejects traits on bosses', () => {
    const raid: RaidSpec = {
      units: [{ unit: 'necromancer', traits: ['swift'] }],
    };
    const errors = validateRaid(raid);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('rejects duplicate traits on one unit', () => {
    const raid: RaidSpec = {
      units: [{ unit: 'goblin', traits: ['swift', 'swift'] }],
    };
    const errors = validateRaid(raid);
    expect(errors.length).toBeGreaterThan(0);
  });
});
