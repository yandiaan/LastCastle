// Deterministic mulberry32 PRNG for daily generation (independent of shared/sim).
// Pure integer math: no Math.random, no Date, no floating-point state.

export type Rng = {
  /** Next unsigned 32-bit integer in [0, 0xffffffff]. */
  nextUint32: () => number;
  /** Next integer in [0, max - 1]. Throws if max <= 0. */
  nextInt: (max: number) => number;
  /** Pick one element uniformly from a non-empty array. */
  pick: <T>(items: readonly T[]) => T;
  /** Return a Fisher-Yates shuffled copy of `items`. */
  shuffle: <T>(items: readonly T[]) => T[];
  /** True with probability `numerator / denominator`. */
  chance: (numerator: number, denominator: number) => boolean;
};

export const createRng = (seed: number): Rng => {
  let state = seed >>> 0;

  const nextUint32 = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };

  const nextInt = (max: number): number => {
    if (max <= 0) {
      throw new Error(`nextInt requires max > 0, got ${max}`);
    }
    return nextUint32() % max;
  };

  const pick = <T>(items: readonly T[]): T => {
    if (items.length === 0) {
      throw new Error('pick requires a non-empty array');
    }
    const chosen = items[nextInt(items.length)];
    if (chosen === undefined) {
      throw new Error('pick: unreachable undefined element');
    }
    return chosen;
  };

  const shuffle = <T>(items: readonly T[]): T[] => {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = nextInt(i + 1);
      const a = copy[i];
      const b = copy[j];
      if (a !== undefined && b !== undefined) {
        copy[i] = b;
        copy[j] = a;
      }
    }
    return copy;
  };

  const chance = (numerator: number, denominator: number): boolean => {
    if (numerator <= 0) return false;
    if (numerator >= denominator) return true;
    return nextInt(denominator) < numerator;
  };

  return { nextUint32, nextInt, pick, shuffle, chance };
};
