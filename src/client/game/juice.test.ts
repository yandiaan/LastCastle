import { describe, expect, it } from 'vitest';
import { FIXTURE_DAILY_SPEC } from '../../shared/content/fixtures';
import { createSim } from '../../shared/sim';
import { createFeedbackTracker } from './feedback';
import {
  computeCountUpScore,
  createFlameIconSvg,
  describeClutch,
  describeWaveClear,
  formatMultiKillLabel,
  formatScoreValue,
  milliTilesToBoardPercent,
  normalizeStreak,
} from './juice';
import { SiegeSession } from './session';

describe('juice helpers', () => {
  it('shows streak only for finite values >= 2', () => {
    expect(normalizeStreak(undefined)).toBeUndefined();
    expect(normalizeStreak(0)).toBeUndefined();
    expect(normalizeStreak(1)).toBeUndefined();
    expect(normalizeStreak(1.9)).toBeUndefined();
    expect(normalizeStreak(Number.NaN)).toBeUndefined();
    expect(normalizeStreak(2)).toBe(2);
    expect(normalizeStreak(5.8)).toBe(5);
  });

  it('formats scores deterministically with thousands separators', () => {
    expect(formatScoreValue(0)).toBe('0');
    expect(formatScoreValue(980)).toBe('980');
    expect(formatScoreValue(20412)).toBe('20,412');
    expect(formatScoreValue(1234567)).toBe('1,234,567');
  });

  it('computes count-up scores and jumps straight to target under reduced motion', () => {
    expect(computeCountUpScore(24500, 0, 900, false)).toBe(0);
    const mid = computeCountUpScore(24500, 450, 900, false);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(24500);
    expect(computeCountUpScore(24500, 900, 900, false)).toBe(24500);
    expect(computeCountUpScore(24500, 1200, 900, false)).toBe(24500);
    expect(computeCountUpScore(24500, 0, 900, true)).toBe(24500);
    expect(computeCountUpScore(24500, 100, 900, true)).toBe(24500);
  });

  it('maps milli-tiles to clamped board percentages', () => {
    expect(milliTilesToBoardPercent(4500, 8000)).toEqual({ leftPct: 50, topPct: 50 });
    expect(milliTilesToBoardPercent(0, 0)).toEqual({ leftPct: 0, topPct: 0 });
    expect(milliTilesToBoardPercent(9000, 16000)).toEqual({ leftPct: 100, topPct: 100 });
    expect(milliTilesToBoardPercent(-500, 20000)).toEqual({ leftPct: 0, topPct: 100 });
  });

  it('formats wave-clear, clutch, and multi-kill copy', () => {
    expect(describeWaveClear(3, false)).toEqual({ title: 'Wave 3 cleared', subtitle: '' });
    expect(describeWaveClear(3, true)).toEqual({
      title: 'PERFECT WAVE',
      subtitle: 'Wave 3 cleared · No leaks',
    });
    expect(describeClutch(4, 2)).toEqual({
      title: 'CLUTCH!',
      subtitle: 'Wave 4 survived · 2 HP left',
    });
    expect(formatMultiKillLabel(3)).toBe('x3 MULTI-KILL');
  });

  it('renders a crisp pixel-art flame SVG icon', () => {
    const svg = createFlameIconSvg(12);
    expect(svg).toContain('width="12"');
    expect(svg).toContain('shape-rendering="crispEdges"');
    expect(svg).toContain('<rect');
  });

  it('feeds a single consumeEvents batch to FeedbackTracker across a real wave', () => {
    const config = {
      ...FIXTURE_DAILY_SPEC,
      waves: [
        { units: [{ unit: 'goblin' as const, traits: [] }] },
        ...FIXTURE_DAILY_SPEC.waves.slice(1),
      ],
      isTutorial: false,
    };
    const run = new SiegeSession(createSim(config));
    const tracker = createFeedbackTracker();
    expect(run.apply({ type: 'build', slot: 0, hero: 'ranger' }).ok).toBe(true);
    expect(run.apply({ type: 'startWave' }).ok).toBe(true);

    const observedSignals: ReturnType<typeof tracker.update> = [];
    for (let i = 0; i < 600 && run.current.waveIndex === 1; i++) {
      run.advance(34);
      const events = run.consumeEvents();
      observedSignals.push(...tracker.update(run.current, events));
    }

    expect(observedSignals).toContainEqual({ type: 'waveClear', waveIndex: 1, perfect: true });
    expect(tracker.stats()).toEqual({
      kills: 1,
      leaks: 0,
      perfectWaves: 1,
      bestMultiKill: 1,
      clutches: 0,
    });
  });
});
