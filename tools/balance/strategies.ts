// Scripted bot strategies. Each one only sees public snapshot info (gold, phase, heroes, waveIndex)
// plus the daily hero list, and drives a live sim through `apply` + `step`.
import { FUSION_FEE, FUSION_RECIPES, HERO_COST, HERO_IDS, HERO_STATS } from '../../src/shared/content/index';
import { createRng } from '../../src/shared/daily/rng';
import { createSim, type Sim, type SimConfig, type SimSnapshot } from '../../src/shared/sim/index';
import { MAX_RUN_TICKS } from '../../src/shared/sim/sim';
import { SLOT_COUNT, type Command, type HeroId, type InputLog } from '../../src/shared/types';

/** Picks the next build-phase command, or null when the bot is done for this phase. */
export type Decide = (snap: SimSnapshot) => Command | null;

export type Strategy = {
  id: string;
  description: string;
  /** true: wait out the full build timer instead of calling startWave (measures natural length). */
  waitFullBuild: boolean;
  create: (config: SimConfig) => Decide;
};

const DAMAGE_PRIORITY: readonly HeroId[] = ['ranger', 'pyromancer', 'knight', 'frostMage', 'rogue', 'cleric'];

const heroesByDamage = (config: SimConfig): HeroId[] =>
  DAMAGE_PRIORITY.filter((hero) => config.heroes.includes(hero));

const baseHero = (hero: string): HeroId | undefined => HERO_IDS.find((id) => id === hero);

const emptySlots = (snap: SimSnapshot): number[] =>
  snap.heroes.flatMap((slot, index) => (slot === null ? [index] : []));

const unpromotedSlots = (snap: SimSnapshot): number[] =>
  snap.heroes.flatMap((slot, index) => (slot !== null && !slot.promoted ? [index] : []));

const heroCount = (snap: SimSnapshot): number => SLOT_COUNT - emptySlots(snap).length;

const tryBuild = (snap: SimSnapshot, slot: number | undefined, hero: HeroId | undefined): Command | null =>
  slot !== undefined && hero !== undefined && snap.gold >= HERO_COST[hero]
    ? { type: 'build', slot, hero }
    : null;

const tryPromote = (snap: SimSnapshot, slot: number | undefined): Command | null => {
  const entry = slot === undefined ? null : snap.heroes[slot];
  const hero = entry ? baseHero(entry.hero) : undefined;
  if (slot === undefined || !entry || entry.promoted || hero === undefined) return null;
  return snap.gold >= HERO_STATS[hero].promoteCost ? { type: 'promote', slot } : null;
};

const idle: Strategy = {
  id: 'idle',
  description: 'only startWave (lower bound)',
  waitFullBuild: false,
  create: () => () => null,
};

const greedyCheap: Strategy = {
  id: 'greedy-cheap',
  description: 'fill slots with the cheapest daily hero, never promote',
  waitFullBuild: false,
  create: (config) => {
    const cheapest = [...config.heroes].sort((a, b) => HERO_COST[a] - HERO_COST[b])[0];
    return (snap) => tryBuild(snap, emptySlots(snap)[0], cheapest);
  },
};

const balancedDecide = (config: SimConfig): Decide => {
  const order = heroesByDamage(config);
  const damagers = order.filter((hero) => hero !== 'cleric');
  return (snap) => {
    const count = heroCount(snap);
    const empty = emptySlots(snap)[0];
    if (count < 4 && empty !== undefined) {
      const pool = count < 2 ? damagers : order;
      return tryBuild(snap, empty, pool[count % pool.length]);
    }
    const promote = tryPromote(snap, unpromotedSlots(snap)[0]);
    if (promote) return promote;
    return tryBuild(snap, empty, order[count % order.length]);
  };
};

const balanced: Strategy = {
  id: 'balanced',
  description: 'one of each daily hero, then promote, then fill remaining slots',
  waitFullBuild: false,
  create: balancedDecide,
};

const balancedWait: Strategy = {
  id: 'balanced-wait',
  description: 'balanced, but waits the full build timer (natural run length)',
  waitFullBuild: true,
  create: balancedDecide,
};

const promoteFirst: Strategy = {
  id: 'promote-first',
  description: 'max 4 heroes, saves gold to promote each one before building the next',
  waitFullBuild: false,
  create: (config) => {
    const order = heroesByDamage(config);
    return (snap) => {
      const count = heroCount(snap);
      const unpromoted = unpromotedSlots(snap)[0];
      if (unpromoted === undefined) {
        return count < 4 ? tryBuild(snap, emptySlots(snap)[0], order[count % order.length]) : null;
      }
      return tryPromote(snap, unpromoted);
    };
  },
};

const fusion: Strategy = {
  id: 'fusion',
  description: 'builds adjacent recipe pairs, promotes both, fuses; falls back to balanced',
  waitFullBuild: false,
  create: (config) => {
    const recipes = Object.values(FUSION_RECIPES).filter(
      ([left, right]) => config.heroes.includes(left) && config.heroes.includes(right),
    );
    if (recipes.length === 0) return balancedDecide(config);

    return (snap) => {
      for (let slot = 0; slot < SLOT_COUNT; slot++) {
        const partner = snap.heroes[slot]?.fusablePartners[0];
        if (partner !== undefined && snap.gold >= FUSION_FEE) return { type: 'fuse', slot, with: partner };
      }
      for (let pair = 0; pair < SLOT_COUNT / 2; pair++) {
        const recipe = recipes[pair % recipes.length];
        const left = pair * 2;
        const right = left + 1;
        const leftSlot = snap.heroes[left];
        const rightSlot = snap.heroes[right];
        if (recipe === undefined) return null;
        if (leftSlot && !rightSlot && baseHero(leftSlot.hero) === undefined) continue; // pair already fused
        if (!leftSlot) return tryBuild(snap, left, recipe[0]);
        if (!rightSlot) return tryBuild(snap, right, recipe[1]);
        if (!leftSlot.promoted) return tryPromote(snap, left);
        if (!rightSlot.promoted) return tryPromote(snap, right);
        return null; // both promoted, saving for the fusion fee
      }
      return null;
    };
  },
};

const random: Strategy = {
  id: 'random',
  description: 'seeded random build/promote choices (deterministic per day)',
  waitFullBuild: false,
  create: (config) => {
    const rng = createRng((config.seed ^ 0x9e3779b9) >>> 0);
    return (snap) => {
      if (rng.chance(1, 4)) return null;
      const empty = emptySlots(snap);
      const unpromoted = unpromotedSlots(snap);
      if (unpromoted.length > 0 && (empty.length === 0 || rng.chance(1, 2))) {
        return tryPromote(snap, rng.pick(unpromoted));
      }
      return empty.length === 0 ? null : tryBuild(snap, rng.pick(empty), rng.pick(config.heroes));
    };
  },
};

export const STRATEGIES: readonly Strategy[] = [
  idle, greedyCheap, balanced, balancedWait, promoteFirst, fusion, random,
];

export type LiveRun = { log: InputLog; sim: Sim; capped: boolean };

/** Drives a live sim to completion (or the tick cap) and records every accepted command. */
export const playStrategy = (strategy: Strategy, config: SimConfig): LiveRun => {
  const sim = createSim(config);
  const decide = strategy.create(config);
  const log: InputLog = [];
  let startedWave = 0;
  let capped = false;

  while (!sim.done) {
    let snap = sim.snapshot();
    if (snap.tick >= MAX_RUN_TICKS) {
      capped = true;
      break;
    }
    if (snap.phase === 'build') {
      for (let guard = 0; guard < 64; guard++) {
        const cmd = decide(snap);
        if (cmd === null || !sim.apply(cmd).ok) break;
        log.push({ tick: snap.tick, cmd });
        snap = sim.snapshot();
      }
      if (!strategy.waitFullBuild && startedWave !== snap.waveIndex) {
        const start: Command = { type: 'startWave' };
        if (sim.apply(start).ok) {
          log.push({ tick: snap.tick, cmd: start });
          startedWave = snap.waveIndex;
        }
      }
    }
    sim.step();
  }
  return { log, sim, capped };
};
