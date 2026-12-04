// Daily generator (B-02). Pure and deterministic: same inputs → identical DailySpec.
// Signatures are fixed so the server can build against them; bodies land with B-02.
import type { DailySpec, DayKey, RaidSpec, Warlord } from '../types';

/** Day 1 of LAST CASTLE. `dayIndex` counts from here. */
export const LAUNCH_DAY: DayKey = '2026-12-04';

/** FNV-1a 32-bit hash of the day key. */
export const daySeed = (_day: DayKey): number => {
  throw new Error('daySeed: not implemented (B-02)');
};

export const dayIndexOf = (_day: DayKey): number => {
  throw new Error('dayIndexOf: not implemented (B-02)');
};

export const nextDay = (_day: DayKey): DayKey => {
  throw new Error('nextDay: not implemented (B-02)');
};

/** Built-in fallback raid used when no Warlord is eligible and mods set no default. */
export const BUILTIN_DEFAULT_RAID: RaidSpec = { units: [] };

export type BuildDailySpecInput = { day: DayKey; raid: RaidSpec; warlord?: Warlord };

export const buildDailySpec = (_input: BuildDailySpecInput): DailySpec => {
  throw new Error('buildDailySpec: not implemented (B-02)');
};
