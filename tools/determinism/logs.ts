// Deterministic generator of randomized InputLogs for the determinism harness (B-05).
// Uses its own seeded RNG so the same seed always yields the same logs.
import { MODIFIER_IDS } from '../../src/shared/content/index';
import { BUILTIN_DEFAULT_RAID, LAUNCH_DAY, buildDailySpec, nextDay, validateRaid } from '../../src/shared/daily/index';
import { createSim, type SimConfig } from '../../src/shared/sim/index';
import { MAX_RUN_TICKS } from '../../src/shared/sim/sim';
import {
  SLOT_COUNT,
  type Command,
  type DayKey,
  type InputLog,
  type RaidSpec,
  type SpawnSpec,
} from '../../src/shared/types';

export type Rng = { state: number };

export const makeRng = (seed: number): Rng => ({ state: seed >>> 0 });

/** mulberry32 step; uint32 out. */
export const nextU32 = (rng: Rng): number => {
  rng.state = (rng.state + 0x6d2b79f5) >>> 0;
  let t = rng.state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return (t ^ (t >>> 14)) >>> 0;
};

export const randInt = (rng: Rng, bound: number): number => nextU32(rng) % bound;

const pick = <T>(rng: Rng, items: readonly T[]): T => {
  const item = items[randInt(rng, items.length)];
  if (item === undefined) throw new Error('pick from empty list');
  return item;
};

export type RaidKind = 'none' | 'default' | 'custom';
export type Style = 'random' | 'builder' | 'idle';

export type GeneratedLog = {
  index: number;
  config: SimConfig;
  raidKind: RaidKind;
  style: Style;
  log: InputLog;
  /** Commands the live sim rejected (never logged). */
  rejected: number;
  /** Fields of the live result derivable from the final snapshot. */
  live: { outcome: 'victory' | 'defeat'; castleHp: number; goldRemaining: number; waveReached: number; ticks: number };
};

const CUSTOM_UNITS = ['goblin', 'wolfRider', 'imp', 'skeletonBrute', 'ghost', 'necromancer'] as const;
const CUSTOM_TRAITS = ['swift', 'shielded', 'armored', 'regenerating'] as const;

const customRaid = (rng: Rng): RaidSpec => {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const count = 3 + randInt(rng, 8);
    const units: SpawnSpec[] = [];
    for (let i = 0; i < count; i += 1) {
      const traits: SpawnSpec['traits'] = [];
      const unit = pick(rng, CUSTOM_UNITS);
      if (unit !== 'necromancer' && randInt(rng, 3) === 0) traits.push(pick(rng, CUSTOM_TRAITS));
      units.push({ unit, traits });
    }
    const raid: RaidSpec = { units };
    if (validateRaid(raid).length === 0) return raid;
  }
  return BUILTIN_DEFAULT_RAID;
};

const DAY_POOL_SIZE = 90;

const dayAt = (offset: number): DayKey => {
  let day = LAUNCH_DAY;
  for (let i = 0; i < offset; i += 1) day = nextDay(day);
  return day;
};

const DAYS: readonly DayKey[] = Array.from({ length: DAY_POOL_SIZE }, (_, i) => dayAt(i));

const garbageCommand = (rng: Rng, heroes: SimConfig['heroes']): Command => {
  const slot = [-1, SLOT_COUNT, SLOT_COUNT + 5, 0.5][randInt(rng, 4)] ?? 99;
  switch (randInt(rng, 5)) {
    case 0: return { type: 'build', slot, hero: pick(rng, heroes) };
    case 1: return { type: 'promote', slot };
    case 2: return { type: 'sell', slot };
    case 3: return { type: 'fuse', slot: randInt(rng, SLOT_COUNT), with: slot };
    default: return { type: 'fuse', slot: 0, with: 0 };
  }
};

const randomCommand = (rng: Rng, heroes: SimConfig['heroes']): Command => {
  const slot = randInt(rng, SLOT_COUNT);
  const roll = randInt(rng, 12);
  if (roll < 4) return { type: 'build', slot, hero: pick(rng, heroes) };
  if (roll < 7) return { type: 'promote', slot };
  if (roll === 7) return { type: 'sell', slot };
  if (roll === 8) return { type: 'fuse', slot, with: slot + (randInt(rng, 2) === 0 ? 1 : -1) };
  if (roll === 9) return garbageCommand(rng, heroes);
  return { type: 'startWave' };
};

export const generateLog = (seed: number, index: number): GeneratedLog => {
  const rng = makeRng((seed ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0);
  const day = pick(rng, DAYS);
  const raidRoll = randInt(rng, 4);
  const raidKind: RaidKind = raidRoll === 0 ? 'none' : raidRoll === 1 ? 'default' : 'custom';
  const raid = raidKind === 'custom' ? customRaid(rng) : BUILTIN_DEFAULT_RAID;
  const daily = buildDailySpec({ day, raid });
  // 'none' = a day with no Warlord; the daily spec then carries the built-in fallback raid.
  const modifier = randInt(rng, 5) === 0 ? pick(rng, MODIFIER_IDS) : daily.modifier;
  const config: SimConfig = { ...daily, modifier, isTutorial: randInt(rng, 4) === 0 };
  const styleRoll = randInt(rng, 10);
  const style: Style = styleRoll < 5 ? 'random' : styleRoll < 9 ? 'builder' : 'idle';
  const actEvery = style === 'random' ? 20 + randInt(rng, 40) : 8 + randInt(rng, 12);

  const sim = createSim(config);
  const log: InputLog = [];
  let rejected = 0;
  let tick = 0;

  const submit = (cmd: Command): void => {
    if (sim.apply(cmd).ok) log.push({ tick, cmd });
    else rejected += 1;
  };

  while (!sim.done && tick < MAX_RUN_TICKS) {
    if (style !== 'idle' && randInt(rng, actEvery) === 0) {
      const snap = sim.snapshot();
      if (style === 'builder') {
        const slot = randInt(rng, 4);
        const fusable = snap.heroes.findIndex((h) => h !== null && h.fusablePartners.length > 0);
        const fusableHero = snap.heroes[fusable];
        const partner = fusableHero?.fusablePartners[0];
        const roll = randInt(rng, 10);
        if (partner !== undefined && roll < 6) submit({ type: 'fuse', slot: fusable, with: partner });
        else if (roll < 3) submit({ type: 'build', slot, hero: pick(rng, config.heroes) });
        else if (roll < 6) submit({ type: 'promote', slot });
        else if (roll === 6) submit(garbageCommand(rng, config.heroes));
        else if (snap.phase === 'build') submit({ type: 'startWave' });
      } else {
        submit(randomCommand(rng, config.heroes));
      }
    } else if (style === 'idle' && randInt(rng, 400) === 0) {
      submit(randInt(rng, 2) === 0 ? { type: 'startWave' } : randomCommand(rng, config.heroes));
    }
    if (sim.done) break;
    sim.step();
    tick += 1;
  }

  const final = sim.snapshot();
  return {
    index,
    config,
    raidKind,
    style,
    log,
    rejected,
    live: {
      outcome: final.phase === 'victory' ? 'victory' : 'defeat',
      castleHp: final.castleHp,
      goldRemaining: final.gold,
      waveReached: final.waveIndex,
      ticks: final.tick,
    },
  };
};

export const generateLogs = (seed: number, count: number): GeneratedLog[] =>
  Array.from({ length: count }, (_, index) => generateLog(seed, index));
