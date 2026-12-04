// Integer-only math helpers for deterministic simulation.

export const BP_ONE = 10_000;

/** Integer floor multiplication by basis points: floor(value * bp / 10000). */
export const floorBp = (value: number, bp: number): number =>
  Math.floor((value * bp) / BP_ONE);

/** Integer half-up rounded multiplication by basis points. */
export const roundBp = (value: number, bp: number): number =>
  Math.floor((value * bp + BP_ONE / 2) / BP_ONE);

/** Squared Euclidean distance between two integer positions. */
export const distSq = (ax: number, ay: number, bx: number, by: number): number => {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
};

/**
 * Integer floor square root using binary search (no floating-point calls).
 * Returns 0 for n <= 0.
 */
export const isqrt = (n: number): number => {
  if (n <= 0) return 0;
  if (n < 4) return 1;
  let lo = 1;
  let hi = n;
  // Tight upper bound for milli-tile distances (~16,000 -> ~256M)
  if (hi > 65_536) {
    hi = Math.min(n, Math.floor(n / 2) + 1);
  }
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const sq = mid * mid;
    if (sq === n) return mid;
    if (sq < n) {
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return hi;
};
