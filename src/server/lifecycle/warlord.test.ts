import { describe, expect, it } from 'vitest';
import type { RaidSpec } from '../../shared/types';
import { parseRaidJson } from './parse';
import { selectWarlord } from './warlord';

const VALID_RAID_A: RaidSpec = {
  units: [
    { unit: 'necromancer', traits: [] }, // 12
    { unit: 'skeletonBrute', traits: ['shielded'] }, // 6
    { unit: 'wolfRider', traits: ['swift'] }, // 3
  ],
};

const VALID_RAID_B: RaidSpec = {
  units: [
    { unit: 'ghost', traits: ['swift'] }, // 4
    { unit: 'imp', traits: [] }, // 2
    { unit: 'goblin', traits: [] }, // 1
  ],
};

const OVER_BUDGET_RAID: RaidSpec = {
  units: [
    { unit: 'necromancer', traits: [] }, // 12
    { unit: 'skeletonBrute', traits: ['shielded'] }, // 6
    { unit: 'skeletonBrute', traits: ['shielded'] }, // 6
    { unit: 'skeletonBrute', traits: ['shielded'] }, // 6
    { unit: 'goblin', traits: [] }, // 1 -> 31 > 30
  ],
};

describe('selectWarlord', () => {
  it('selects #1 when #1 has a valid raid and was not Warlord on the closing day', () => {
    const result = selectWarlord('2026-12-04', [
      { userId: 't2_1', username: 'alice', raid: VALID_RAID_A },
      { userId: 't2_2', username: 'bob', raid: VALID_RAID_B },
    ]);

    expect(result).toEqual({
      warlord: { userId: 't2_1', username: 'alice', day: '2026-12-04' },
      raid: VALID_RAID_A,
    });
  });

  it('falls through to #2 when #1 saved no raid', () => {
    const result = selectWarlord('2026-12-04', [
      { userId: 't2_1', username: 'alice' },
      { userId: 't2_2', username: 'bob', raid: VALID_RAID_B },
    ]);

    expect(result).toEqual({
      warlord: { userId: 't2_2', username: 'bob', day: '2026-12-04' },
      raid: VALID_RAID_B,
    });
  });

  it('falls through when #1 was Warlord of the closing day (no back-to-back)', () => {
    const result = selectWarlord('2026-12-05', [
      {
        userId: 't2_1',
        username: 'alice',
        lastWarlordDay: '2026-12-05',
        raid: VALID_RAID_A,
      },
      { userId: 't2_2', username: 'bob', raid: VALID_RAID_B },
    ]);

    expect(result).toEqual({
      warlord: { userId: 't2_2', username: 'bob', day: '2026-12-05' },
      raid: VALID_RAID_B,
    });
  });

  it('allows #1 when #1 was Warlord on an earlier day before the closing day', () => {
    const result = selectWarlord('2026-12-06', [
      {
        userId: 't2_1',
        username: 'alice',
        lastWarlordDay: '2026-12-05',
        raid: VALID_RAID_A,
      },
      { userId: 't2_2', username: 'bob', raid: VALID_RAID_B },
    ]);

    expect(result).toEqual({
      warlord: { userId: 't2_1', username: 'alice', day: '2026-12-06' },
      raid: VALID_RAID_A,
    });
  });

  it('skips candidates with invalid raids (over budget, empty, or malformed JSON)', () => {
    const result = selectWarlord('2026-12-04', [
      { userId: 't2_1', username: 'alice', raid: OVER_BUDGET_RAID },
      { userId: 't2_2', username: 'charlie', raid: { units: [] } },
      { userId: 't2_3', username: 'dave', raid: '{broken json' },
      { userId: 't2_4', username: 'bob', raid: JSON.stringify(VALID_RAID_B) },
    ]);

    expect(result).toEqual({
      warlord: { userId: 't2_4', username: 'bob', day: '2026-12-04' },
      raid: VALID_RAID_B,
    });
  });

  it('returns null when nobody is eligible', () => {
    expect(selectWarlord('2026-12-05', [])).toBeNull();

    const result = selectWarlord('2026-12-05', [
      {
        userId: 't2_1',
        username: 'alice',
        lastWarlordDay: '2026-12-05',
        raid: VALID_RAID_A,
      },
      { userId: 't2_2', username: 'bob' },
      { userId: 't2_3', username: 'charlie', raid: OVER_BUDGET_RAID },
    ]);

    expect(result).toBeNull();
  });
});

describe('parseRaidJson', () => {
  it('parses and validates a legal RaidSpec JSON string', () => {
    const parsed = parseRaidJson(JSON.stringify(VALID_RAID_A));
    expect(parsed).toEqual({ raid: VALID_RAID_A, errors: [] });
  });

  it('rejects malformed JSON and structural errors without throwing', () => {
    expect(parseRaidJson('')).toEqual({
      raid: null,
      errors: ['Default raid JSON is required.'],
    });
    expect(parseRaidJson('{not-json')).toEqual({
      raid: null,
      errors: ['Invalid JSON syntax.'],
    });
    expect(parseRaidJson('{"units":"bad"}')).toEqual({
      raid: null,
      errors: ['Raid JSON must be an object with a "units" array.'],
    });
    expect(parseRaidJson('{"units":[{"unit":"dragon","traits":[]}]}')).toEqual({
      raid: null,
      errors: ['Unknown unit: "dragon".'],
    });
  });
});
