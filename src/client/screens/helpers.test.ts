import { describe, expect, it } from 'vitest';
import { FIXTURE_TODAY } from '../fixtures/today';
import type { RunResult, TodayResponse } from '../../shared/types';
import {
  buildSimConfig,
  computeHearts,
  computeScoreBreakdown,
  formatInt,
  getRunModeNotice,
  summarizeRaidPreview,
} from './helpers';

const me = (patch: Partial<TodayResponse['me']>): TodayResponse['me'] => ({ ...FIXTURE_TODAY.me, ...patch });

describe('buildSimConfig', () => {
  it('copies the daily spec and tutorial flag, including the warlord', () => {
    const config = buildSimConfig(FIXTURE_TODAY, true);
    expect(config.isTutorial).toBe(true);
    expect(config.day).toBe(FIXTURE_TODAY.day);
    expect(config.seed).toBe(FIXTURE_TODAY.seed);
    expect(config.heroes).toEqual(FIXTURE_TODAY.heroes);
    expect(config.waves).toEqual(FIXTURE_TODAY.waves);
    expect(config.warlord).toEqual(FIXTURE_TODAY.warlord);
  });

  it('omits the warlord key when absent', () => {
    const { warlord: _warlord, ...rest } = FIXTURE_TODAY;
    const config = buildSimConfig(rest, false);
    expect('warlord' in config).toBe(false);
  });

  it('does not alias the source waves', () => {
    const config = buildSimConfig(FIXTURE_TODAY, false);
    expect(config.waves[0]).not.toBe(FIXTURE_TODAY.waves[0]);
  });
});

describe('computeScoreBreakdown', () => {
  const result: RunResult = {
    outcome: 'victory',
    castleHp: 14,
    goldRemaining: 37,
    killedRaidCost: 18,
    hpLostWave8: 6,
    waveReached: 8,
    ticks: 100,
    score: 14217,
  };

  it('splits points per source', () => {
    const b = computeScoreBreakdown(result);
    expect(b.castlePoints).toBe(14000);
    expect(b.goldPoints).toBe(37);
    expect(b.killPoints).toBe(180);
    expect(b.castlePoints + b.goldPoints + b.killPoints).toBe(b.total);
  });

  it('prefers the verified score', () => {
    expect(computeScoreBreakdown(result, 1).total).toBe(1);
  });
});

describe('computeHearts', () => {
  it('maps 20 HP to 10 hearts and 0 HP to none', () => {
    expect(computeHearts(20).filled).toBe(10);
    expect(computeHearts(0).filled).toBe(0);
  });

  it('keeps one heart while the castle survives', () => {
    expect(computeHearts(1).filled).toBe(1);
    expect(computeHearts(2).filled).toBe(1);
    expect(computeHearts(3).filled).toBe(2);
  });

  it('clamps out-of-range HP', () => {
    expect(computeHearts(99).hp).toBe(20);
    expect(computeHearts(-5).filled).toBe(0);
  });
});

describe('getRunModeNotice', () => {
  it('warns when the next run is ranked', () => {
    const notice = getRunModeNotice(me({ rankedUsed: false, tutorialDone: true }));
    expect(notice.mode).toBe('ranked');
    expect(notice.isWarning).toBe(true);
    expect(notice.label).toContain('RANKED');
  });

  it('shows tutorial for first-ever runs', () => {
    expect(getRunModeNotice(me({ tutorialDone: false })).label).toBe('Tutorial');
  });

  it('is practice once ranked is used or when logged out', () => {
    expect(getRunModeNotice(me({ rankedUsed: true })).label).toBe('Practice run');
    const { username: _username, ...anonMe } = FIXTURE_TODAY.me;
    const anon = getRunModeNotice(anonMe);
    expect(anon.mode).toBe('practice');
    expect(anon.isWarning).toBe(false);
  });
});

describe('summarizeRaidPreview', () => {
  it('lists distinct unit types with counts, not order', () => {
    const items = summarizeRaidPreview({
      units: [
        { unit: 'goblin', traits: [] },
        { unit: 'ogreWarlord', traits: [] },
        { unit: 'goblin', traits: ['swift'] },
      ],
    });
    expect(items).toEqual([
      { unit: 'ogreWarlord', count: 1, isBoss: true },
      { unit: 'goblin', count: 2, isBoss: false },
    ]);
  });
});

describe('formatInt', () => {
  it('adds thousands separators', () => {
    expect(formatInt(20412)).toBe('20,412');
    expect(formatInt(999)).toBe('999');
  });
});
