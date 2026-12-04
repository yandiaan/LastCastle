// Leaderboard score encoding/decoding and streak helpers (B-03, B-04, B-12).
// Pure functions with no Redis dependency so they can be unit-tested in isolation.
import { nextDay } from '../../shared/daily';
import type { DayKey } from '../../shared/types';

export const SCORE_STRIDE = 1_000_000;
export const MAX_TIE_OFFSET = 999_999;
export const MAX_ENCODABLE_SCORE = Math.floor(
  (Number.MAX_SAFE_INTEGER - MAX_TIE_OFFSET) / SCORE_STRIDE
);

/**
 * Encodes a run score and 1-based per-day submission sequence into a single ZSET score < 2^53.
 * Higher score wins; equal scores break ties in favor of smaller `seq` (earlier submission).
 */
export const encodeScore = (score: number, seq: number): number => {
  const safeScore = Number.isFinite(score)
    ? Math.min(MAX_ENCODABLE_SCORE, Math.max(0, Math.floor(score)))
    : 0;
  const safeSeq = Number.isFinite(seq)
    ? Math.min(MAX_TIE_OFFSET, Math.max(0, Math.floor(seq)))
    : MAX_TIE_OFFSET;
  return safeScore * SCORE_STRIDE + (MAX_TIE_OFFSET - safeSeq);
};

/** Extracts the real integer run score from an encoded ZSET score. */
export const decodeScore = (encoded: number): number => {
  if (!Number.isFinite(encoded) || encoded <= 0) {
    return 0;
  }
  return Math.floor(encoded / SCORE_STRIDE);
};

/**
 * Computes the updated daily ranked streak when locking a ranked run on `currentDay`.
 * Increments `prevStreak` iff `lastDay` is the calendar day immediately before `currentDay`.
 */
export const computeStreak = (
  prevStreak: number,
  lastDay: DayKey | undefined,
  currentDay: DayKey
): number => {
  const base = Number.isInteger(prevStreak) && prevStreak > 0 ? prevStreak : 0;
  if (lastDay === undefined || lastDay.length === 0) {
    return 1;
  }
  try {
    return nextDay(lastDay) === currentDay ? base + 1 : 1;
  } catch {
    return 1;
  }
};
