import { describe, expect, it } from 'vitest';
import { SLOT_COUNT, type HeroId } from '../../shared/types';
import {
  MAX_LOG_ENTRIES,
  parseLeaderboardQuery,
  parseRaidBody,
  parseRunStartBody,
  parseSettingsBody,
  validateInputLog,
} from './validate';

const ROTATION: readonly HeroId[] = ['ranger', 'knight', 'frostMage', 'pyromancer'];

describe('validateInputLog', () => {
  it('accepts an empty log and valid commands with non-decreasing integer ticks', () => {
    expect(validateInputLog([], ROTATION)).toEqual({ ok: true, value: [] });

    const valid = [
      { tick: 0, cmd: { type: 'build', slot: 0, hero: 'ranger' } },
      { tick: 0, cmd: { type: 'build', slot: 1, hero: 'pyromancer' } },
      { tick: 30, cmd: { type: 'startWave' } },
      { tick: 120, cmd: { type: 'promote', slot: 0 } },
      { tick: 180, cmd: { type: 'fuse', slot: 0, with: 1 } },
      { tick: 300, cmd: { type: 'sell', slot: 0 } },
    ];
    const result = validateInputLog(valid, ROTATION);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toEqual(valid);
    }
  });

  it('rejects non-monotonic ticks and invalid tick values', () => {
    const decreasing = [
      { tick: 15, cmd: { type: 'startWave' } },
      { tick: 14, cmd: { type: 'startWave' } },
    ];
    expect(validateInputLog(decreasing, ROTATION).ok).toBe(false);

    expect(validateInputLog([{ tick: -1, cmd: { type: 'startWave' } }], ROTATION).ok).toBe(false);
    expect(validateInputLog([{ tick: 1.5, cmd: { type: 'startWave' } }], ROTATION).ok).toBe(false);
  });

  it('rejects out-of-range or non-integer slot indices', () => {
    expect(
      validateInputLog([{ tick: 0, cmd: { type: 'build', slot: -1, hero: 'ranger' } }], ROTATION).ok
    ).toBe(false);
    expect(
      validateInputLog(
        [{ tick: 0, cmd: { type: 'build', slot: SLOT_COUNT, hero: 'ranger' } }],
        ROTATION
      ).ok
    ).toBe(false);
    expect(
      validateInputLog([{ tick: 0, cmd: { type: 'promote', slot: 2.2 } }], ROTATION).ok
    ).toBe(false);
    expect(
      validateInputLog([{ tick: 0, cmd: { type: 'sell', slot: 99 } }], ROTATION).ok
    ).toBe(false);
    expect(
      validateInputLog([{ tick: 0, cmd: { type: 'fuse', slot: 0, with: SLOT_COUNT } }], ROTATION).ok
    ).toBe(false);
  });

  it('rejects heroes not in today rotation and unknown hero ids', () => {
    // 'rogue' is a valid HeroId globally, but not in ROTATION
    const offRotation = [{ tick: 0, cmd: { type: 'build', slot: 0, hero: 'rogue' } }];
    expect(validateInputLog(offRotation, ROTATION).ok).toBe(false);

    const unknownHero = [{ tick: 0, cmd: { type: 'build', slot: 0, hero: 'necromancer' } }];
    expect(validateInputLog(unknownHero, ROTATION).ok).toBe(false);
  });

  it('rejects unknown command types and non-array logs', () => {
    expect(validateInputLog('not-an-array', ROTATION).ok).toBe(false);
    expect(
      validateInputLog([{ tick: 0, cmd: { type: 'cheatGold', amount: 9999 } }], ROTATION).ok
    ).toBe(false);
    expect(validateInputLog([{ tick: 0, cmd: null }], ROTATION).ok).toBe(false);
  });

  it('accepts MAX_LOG_ENTRIES and rejects oversized logs (> 20,000 entries)', () => {
    const atLimit = Array.from({ length: MAX_LOG_ENTRIES }, (_, i) => ({
      tick: i,
      cmd: { type: 'startWave' },
    }));
    expect(validateInputLog(atLimit, ROTATION).ok).toBe(true);

    const oversized = Array.from({ length: MAX_LOG_ENTRIES + 1 }, (_, i) => ({
      tick: i,
      cmd: { type: 'startWave' },
    }));
    expect(validateInputLog(oversized, ROTATION).ok).toBe(false);
  });
});

describe('parseRaidBody', () => {
  it('parses a structurally valid raid and strips untrusted extra properties', () => {
    const raw = {
      extraTop: 'ignored',
      units: [
        { unit: 'necromancer', traits: [], extraUnitProp: 123 },
        { unit: 'wolfRider', traits: ['swift'] },
      ],
    };
    const parsed = parseRaidBody(raw);
    expect(parsed).toEqual({
      ok: true,
      value: {
        units: [
          { unit: 'necromancer', traits: [] },
          { unit: 'wolfRider', traits: ['swift'] },
        ],
      },
    });
  });

  it('flags structurally malformed bodies as malformed', () => {
    expect(parseRaidBody(null)).toMatchObject({ ok: false, kind: 'malformed' });
    expect(parseRaidBody({})).toMatchObject({ ok: false, kind: 'malformed' });
    expect(parseRaidBody({ units: 'bad' })).toMatchObject({ ok: false, kind: 'malformed' });
    expect(parseRaidBody({ units: [42] })).toMatchObject({ ok: false, kind: 'malformed' });
    expect(parseRaidBody({ units: [{ unit: 123, traits: [] }] })).toMatchObject({
      ok: false,
      kind: 'malformed',
    });
    expect(parseRaidBody({ units: [{ unit: 'goblin', traits: 'swift' }] })).toMatchObject({
      ok: false,
      kind: 'malformed',
    });
  });

  it('collects unknown unit and trait ids as validation errors', () => {
    const badIds = parseRaidBody({
      units: [{ unit: 'dragon', traits: ['invisible'] }],
    });
    expect(badIds.ok).toBe(false);
    if (!badIds.ok && badIds.kind === 'invalid') {
      expect(badIds.errors.length).toBe(2);
    }
  });
});

describe('other request parsers', () => {
  it('validates run/start and settings payloads', () => {
    expect(parseRunStartBody({ mode: 'auto' })).toEqual({ ok: true, value: { mode: 'auto' } });
    expect(parseRunStartBody({ mode: 'ranked' }).ok).toBe(false);
    expect(parseRunStartBody(null).ok).toBe(false);

    expect(parseSettingsBody({ sound: false, reducedMotion: true })).toEqual({
      ok: true,
      value: { sound: false, reducedMotion: true },
    });
    expect(parseSettingsBody({ sound: '1', reducedMotion: false }).ok).toBe(false);
  });

  it('parses leaderboard scope and clamps limit to 1..50', () => {
    expect(parseLeaderboardQuery(undefined, undefined)).toEqual({
      ok: true,
      value: { scope: 'today', limit: 10 },
    });
    expect(parseLeaderboardQuery('today', '0')).toEqual({
      ok: true,
      value: { scope: 'today', limit: 1 },
    });
    expect(parseLeaderboardQuery('warlords', '500')).toEqual({
      ok: true,
      value: { scope: 'warlords', limit: 50 },
    });
    expect(parseLeaderboardQuery('invalid', '10').ok).toBe(false);
  });
});
