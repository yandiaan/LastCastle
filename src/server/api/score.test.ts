import { describe, expect, it } from 'vitest';
import {
  MAX_ENCODABLE_SCORE,
  MAX_TIE_OFFSET,
  computeStreak,
  decodeScore,
  encodeScore,
} from './score';

describe('encodeScore and decodeScore', () => {
  it('round-trips scores across sequence numbers and stays within safe integer bounds', () => {
    const scores = [0, 1, 550, 21_430, 48_210, MAX_ENCODABLE_SCORE];
    const seqs = [1, 2, 500, MAX_TIE_OFFSET];

    for (const score of scores) {
      for (const seq of seqs) {
        const encoded = encodeScore(score, seq);
        expect(Number.isSafeInteger(encoded)).toBe(true);
        expect(encoded).toBeLessThanOrEqual(Number.MAX_SAFE_INTEGER);
        expect(encoded).toBeGreaterThanOrEqual(0);
        expect(decodeScore(encoded)).toBe(score);
      }
    }
  });

  it('orders higher scores strictly above lower scores regardless of submission sequence', () => {
    const lateHigher = encodeScore(18_001, MAX_TIE_OFFSET);
    const earlyLower = encodeScore(18_000, 1);
    expect(lateHigher).toBeGreaterThan(earlyLower);
  });

  it('breaks equal-score ties in favor of earlier submission sequence', () => {
    const first = encodeScore(20_500, 1);
    const second = encodeScore(20_500, 2);
    const third = encodeScore(20_500, 3);

    expect(first).toBeGreaterThan(second);
    expect(second).toBeGreaterThan(third);
    expect(decodeScore(first)).toBe(20_500);
    expect(decodeScore(second)).toBe(20_500);
    expect(decodeScore(third)).toBe(20_500);
  });
});

describe('computeStreak', () => {
  it('starts at 1 when user has no previous ranked day', () => {
    expect(computeStreak(0, undefined, '2026-12-04')).toBe(1);
    expect(computeStreak(5, '', '2026-12-04')).toBe(1);
  });

  it('increments streak when lastDay is immediately prior to currentDay', () => {
    expect(computeStreak(1, '2026-12-04', '2026-12-05')).toBe(2);
    expect(computeStreak(7, '2026-12-31', '2027-01-01')).toBe(8);
    expect(computeStreak(3, '2028-02-28', '2028-02-29')).toBe(4);
    expect(computeStreak(4, '2028-02-29', '2028-03-01')).toBe(5);
  });

  it('resets streak to 1 when a day is skipped or lastDay is invalid', () => {
    expect(computeStreak(4, '2026-12-04', '2026-12-06')).toBe(1);
    expect(computeStreak(4, '2026-12-05', '2026-12-05')).toBe(1);
    expect(computeStreak(4, 'not-a-date', '2026-12-05')).toBe(1);
  });
});
