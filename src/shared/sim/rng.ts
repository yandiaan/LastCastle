// Deterministic 32-bit PRNG (mulberry32) using integer bitwise operations only.

export type RngState = {
  state: number;
};

export const createRng = (seed: number): RngState => ({
  state: seed >>> 0,
});

/** Advances the PRNG and returns an unsigned 32-bit integer in [0, 0xffffffff]. */
export const nextUint32 = (rng: RngState): number => {
  rng.state = (rng.state + 0x6d2b79f5) | 0;
  let t = Math.imul(rng.state ^ (rng.state >>> 15), 1 | rng.state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return (t ^ (t >>> 14)) >>> 0;
};

/** Returns a deterministic integer in [0, max). */
export const nextInt = (rng: RngState, max: number): number => {
  if (max <= 1) return 0;
  return nextUint32(rng) % max;
};
