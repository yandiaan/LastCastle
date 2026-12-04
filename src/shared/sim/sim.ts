import {
  BUILD_PHASE_TICKS,
  EARLY_START_GOLD_PER_SECOND,
  EARLY_START_MAX_GOLD,
  FUSED_HERO_STATS,
  FUSION_FEE,
  HERO_STATS,
  MODIFIER_EFFECTS,
  SELL_REFUND_BP,
  STARTING_GOLD,
  WAVE_BONUS_BASE_GOLD,
  WAVE_BONUS_GOLD_PER_WAVE,
} from '../content/index';
import {
  CASTLE_MAX_HP,
  SLOT_COUNT,
  TICKS_PER_SECOND,
  WAVE_COUNT,
  type Command,
  type HeroId,
  type InputLog,
  type RunResult,
  type SpawnSpec,
} from '../types';
import { getFusablePartners, getFusionResult, isFusedHeroId } from './fusion';
import { resolveProjectileImpact, tickHero } from './heroes';
import { floorBp } from './math';
import { CASTLE_POS, TOTAL_PATH_LENGTH, positionAtProgress } from './path';
import { createRng } from './rng';
import type { ProjectileEntity, SimContext, SimState, VillainEntity } from './types';
import {
  createVillainEntity,
  getEffectiveSpeedPerSecond,
  tickVillainEffects,
  tickVillainSpecials,
} from './villains';
import { SPAWN_INTERVAL_TICKS, buildWaveSpawns } from './waves';
import type {
  ApplyResult,
  HeroSnapshot,
  ProjectileSnapshot,
  Sim,
  SimConfig,
  SimEvent,
  SimSnapshot,
  VillainSnapshot,
} from './index';

/** Hard cap on simulation length (20 min at 30 Hz) so stalled logs always terminate. */
export const MAX_RUN_TICKS = 36_000;

const isValidSlot = (slot: number): boolean =>
  Number.isInteger(slot) && slot >= 0 && slot < SLOT_COUNT;

const getBaseHeroCost = (hero: HeroId): number | null => {
  switch (hero) {
    case 'ranger':
    case 'knight':
    case 'rogue':
    case 'frostMage':
    case 'pyromancer':
    case 'cleric':
      return HERO_STATS[hero].cost;
    default:
      return null;
  }
};

const getBasePromoteCost = (hero: HeroId): number => HERO_STATS[hero].promoteCost;

const beginWave = (state: SimState, emit: (event: SimEvent) => void): void => {
  const waveSpec = state.config.waves[state.waveIndex - 1];
  state.phase = 'wave';
  state.spawnQueue = waveSpec ? buildWaveSpawns(waveSpec, state.modifier) : [];
  state.spawnCooldown = 0;
  emit({ type: 'waveStart', waveIndex: state.waveIndex });
};

const createSimInternal = (
  config: SimConfig,
  recordEvents: boolean,
): { sim: Sim; state: SimState } => {
  if (config.waves.length !== WAVE_COUNT) {
    throw new Error(`Expected ${WAVE_COUNT} waves, got ${config.waves.length}`);
  }

  const startingGold =
    STARTING_GOLD +
    (config.modifier === 'blessing' ? MODIFIER_EFFECTS.blessing.extraStartingGold : 0);

  const state: SimState = {
    config,
    modifier: config.modifier,
    rng: createRng(config.seed),
    tick: 0,
    phase: 'build',
    waveIndex: 1,
    buildTicksLeft: BUILD_PHASE_TICKS,
    waitingForFirstBuild: config.isTutorial,
    gold: startingGold,
    castleHp: CASTLE_MAX_HP,
    castleHpHealed: 0,
    killedRaidCost: 0,
    hpLostWave8: 0,
    done: false,
    nextEntityId: 1,
    heroes: Array.from({ length: SLOT_COUNT }, () => null),
    villains: [],
    projectiles: [],
    spawnQueue: [],
    spawnCooldown: 0,
    recordEvents,
    pendingEvents: [],
  };

  const emit = (event: SimEvent): void => {
    if (state.recordEvents) {
      state.pendingEvents.push(event);
    }
  };

  const spawnVillain = (
    spec: SpawnSpec,
    progress: number,
    summoner?: { id: number; hp?: number },
  ): void => {
    const id = state.nextEntityId;
    state.nextEntityId += 1;
    const entity = createVillainEntity(id, spec, progress, summoner !== undefined, state.modifier, summoner?.hp);
    state.villains.push(entity);
    if (summoner) {
      emit({ type: 'summon', id, unit: entity.unit, summonerId: summoner.id, x: entity.x, y: entity.y });
    }
  };

  const ctx: SimContext = { state, emit, spawnVillain };

  const apply = (cmd: Command): ApplyResult => {
    if (state.done) {
      return { ok: false, reason: 'game is already over' };
    }

    switch (cmd.type) {
      case 'build': {
        if (!config.heroes.includes(cmd.hero)) {
          return { ok: false, reason: 'hero not in daily rotation' };
        }
        const cost = getBaseHeroCost(cmd.hero);
        if (cost === null) {
          return { ok: false, reason: 'unknown hero' };
        }
        if (!isValidSlot(cmd.slot)) {
          return { ok: false, reason: 'invalid slot' };
        }
        if (state.heroes[cmd.slot] !== null) {
          return { ok: false, reason: 'slot is already occupied' };
        }
        if (state.gold < cost) {
          return { ok: false, reason: 'not enough gold' };
        }

        state.gold -= cost;
        state.heroes[cmd.slot] = {
          hero: cmd.hero,
          promoted: false,
          fused: false,
          totalSpent: cost,
          cooldown: 0,
          stunTicksLeft: 0,
        };
        if (state.waitingForFirstBuild) {
          state.waitingForFirstBuild = false;
        }
        emit({ type: 'build', slot: cmd.slot, hero: cmd.hero });
        return { ok: true };
      }

      case 'promote': {
        if (!isValidSlot(cmd.slot)) {
          return { ok: false, reason: 'invalid slot' };
        }
        const heroEntity = state.heroes[cmd.slot];
        if (!heroEntity) {
          return { ok: false, reason: 'slot is empty' };
        }
        if (heroEntity.fused || heroEntity.promoted) {
          return { ok: false, reason: 'hero is already promoted' };
        }
        if (isFusedHeroId(heroEntity.hero)) {
          return { ok: false, reason: 'fused hero cannot be promoted' };
        }
        const promoteCost = getBasePromoteCost(heroEntity.hero);
        if (state.gold < promoteCost) {
          return { ok: false, reason: 'not enough gold' };
        }

        state.gold -= promoteCost;
        heroEntity.totalSpent += promoteCost;
        heroEntity.promoted = true;
        emit({ type: 'promote', slot: cmd.slot });
        return { ok: true };
      }

      case 'sell': {
        if (!isValidSlot(cmd.slot)) {
          return { ok: false, reason: 'invalid slot' };
        }
        const heroEntity = state.heroes[cmd.slot];
        if (!heroEntity) {
          return { ok: false, reason: 'slot is empty' };
        }
        const refund = floorBp(heroEntity.totalSpent, SELL_REFUND_BP);
        state.gold += refund;
        state.heroes[cmd.slot] = null;
        emit({ type: 'sell', slot: cmd.slot });
        return { ok: true };
      }

      case 'fuse': {
        const { slot, with: partner } = cmd;
        if (!isValidSlot(slot) || !isValidSlot(partner)) {
          return { ok: false, reason: 'invalid slot' };
        }
        const first = state.heroes[slot];
        const second = state.heroes[partner];
        if (!first || !second) {
          return { ok: false, reason: 'both slots must contain a hero' };
        }
        const hero = getFusionResult(state.heroes, slot, partner);
        if (!hero) {
          return { ok: false, reason: 'slots cannot fuse' };
        }
        if (state.gold < FUSION_FEE) {
          return { ok: false, reason: 'not enough gold' };
        }

        state.gold -= FUSION_FEE;
        state.heroes[slot] = {
          hero,
          promoted: true,
          fused: true,
          totalSpent: first.totalSpent + second.totalSpent + FUSION_FEE,
          cooldown: Math.max(first.cooldown, second.cooldown),
          stunTicksLeft: Math.max(first.stunTicksLeft, second.stunTicksLeft),
        };
        state.heroes[partner] = null;
        emit({ type: 'fuse', slot, with: partner, hero });
        return { ok: true };
      }

      case 'startWave': {
        if (state.phase !== 'build') {
          return { ok: false, reason: 'not in build phase' };
        }
        if (state.waitingForFirstBuild) {
          return { ok: false, reason: 'build a hero first' };
        }
        const wholeSecondsLeft = Math.floor(state.buildTicksLeft / TICKS_PER_SECOND);
        const bonus = Math.min(
          EARLY_START_MAX_GOLD,
          wholeSecondsLeft * EARLY_START_GOLD_PER_SECOND,
        );
        state.gold += bonus;
        state.buildTicksLeft = 0;
        beginWave(state, emit);
        return { ok: true };
      }
    }
  };

  const advanceProjectiles = (): void => {
    if (state.projectiles.length === 0) return;

    const villainById = new Map<number, VillainEntity>();
    for (const villain of state.villains) {
      if (villain.alive) {
        villainById.set(villain.id, villain);
      }
    }

    const remaining: ProjectileEntity[] = [];

    for (const proj of state.projectiles) {
      const target = villainById.get(proj.targetId);
      if (target && target.alive) {
        proj.toX = target.x;
        proj.toY = target.y;
      }

      proj.ticksElapsed += 1;
      if (proj.ticksElapsed >= proj.totalTicks) {
        resolveProjectileImpact(ctx, proj);
      } else {
        proj.fromX =
          proj.originX +
          Math.floor(((proj.toX - proj.originX) * proj.ticksElapsed) / proj.totalTicks);
        proj.fromY =
          proj.originY +
          Math.floor(((proj.toY - proj.originY) * proj.ticksElapsed) / proj.totalTicks);
        remaining.push(proj);
      }
    }

    state.projectiles = remaining;
  };

  const step = (): void => {
    if (state.done) return;

    state.tick += 1;

    if (state.phase === 'build') {
      if (state.waitingForFirstBuild) return;
      state.buildTicksLeft -= 1;
      if (state.buildTicksLeft <= 0) {
        state.buildTicksLeft = 0;
        beginWave(state, emit);
      }
      return;
    }

    if (state.phase !== 'wave') return;

    // 1. Spawn scheduled villains
    if (state.spawnQueue.length > 0) {
      if (state.spawnCooldown <= 0) {
        const nextSpec = state.spawnQueue.shift();
        if (nextSpec) {
          spawnVillain(nextSpec, 0);
        }
        state.spawnCooldown = SPAWN_INTERVAL_TICKS - 1;
      } else {
        state.spawnCooldown -= 1;
      }
    }

    // 2. Tick active status effects (burn, slow)
    for (const villain of state.villains) {
      tickVillainEffects(ctx, villain);
    }

    // 3. Tick villain specials (Necromancer summon, etc.)
    const activeBeforeSpecials = [...state.villains];
    for (const villain of activeBeforeSpecials) {
      tickVillainSpecials(ctx, villain);
    }

    // 4. Move villains and resolve castle leaks
    for (const villain of state.villains) {
      if (!villain.alive) continue;

      const speed = getEffectiveSpeedPerSecond(villain, state.modifier);
      villain.moveRemainder += speed;
      const stepDist = Math.floor(villain.moveRemainder / TICKS_PER_SECOND);
      villain.moveRemainder -= stepDist * TICKS_PER_SECOND;
      villain.progress += stepDist;

      if (villain.progress >= TOTAL_PATH_LENGTH) {
        const actualLeak = Math.min(state.castleHp, villain.leakDamage);
        state.castleHp -= actualLeak;
        if (state.waveIndex === WAVE_COUNT) {
          state.hpLostWave8 += actualLeak;
        }
        emit({
          type: 'leak',
          id: villain.id,
          damage: actualLeak,
          x: CASTLE_POS.x,
          y: CASTLE_POS.y,
        });
        villain.alive = false;

        if (state.castleHp <= 0) {
          state.castleHp = 0;
          state.phase = 'defeat';
          state.done = true;
          state.villains = state.villains.filter((v) => v.alive);
          state.projectiles = [];
          return;
        }
      } else {
        const pos = positionAtProgress(villain.progress);
        villain.x = pos.x;
        villain.y = pos.y;
      }
    }
    state.villains = state.villains.filter((v) => v.alive);

    // 5. Advance projectiles and resolve impacts
    advanceProjectiles();
    state.villains = state.villains.filter((v) => v.alive);

    // 6. Tick heroes and execute attacks
    for (let slot = 0; slot < SLOT_COUNT; slot += 1) {
      const hero = state.heroes[slot];
      if (hero) {
        tickHero(ctx, slot, hero);
      }
    }
    state.villains = state.villains.filter((v) => v.alive);

    // 7. Check wave completion
    if (state.spawnQueue.length === 0 && state.villains.length === 0 && !state.done) {
      const heal = FUSED_HERO_STATS.paladin.castleHeal;
      if (heal && state.heroes.some((hero) => hero?.hero === 'paladin')) {
        const restored = Math.min(
          heal.hpPerWave,
          CASTLE_MAX_HP - state.castleHp,
          heal.maxPerRun - state.castleHpHealed,
        );
        state.castleHp += restored;
        state.castleHpHealed += restored;
      }
      emit({ type: 'waveEnd', waveIndex: state.waveIndex });

      const extraWaveGold =
        state.modifier === 'haste' ? MODIFIER_EFFECTS.haste.extraWaveGold : 0;
      state.gold +=
        WAVE_BONUS_BASE_GOLD + WAVE_BONUS_GOLD_PER_WAVE * state.waveIndex + extraWaveGold;
      state.projectiles = [];

      if (state.waveIndex >= WAVE_COUNT) {
        state.phase = 'victory';
        state.done = true;
      } else {
        state.waveIndex += 1;
        state.phase = 'build';
        state.buildTicksLeft = BUILD_PHASE_TICKS;
      }
    }
  };

  const snapshot = (): SimSnapshot => {
    const heroes: (HeroSnapshot | null)[] = state.heroes.map((hero, slot) =>
      hero
        ? {
            hero: hero.hero,
            promoted: hero.promoted,
            cooldown: hero.cooldown,
            fusablePartners: getFusablePartners(state, slot),
          }
        : null,
    );

    const villains: VillainSnapshot[] = state.villains.map((v) => ({
      id: v.id,
      unit: v.unit,
      x: v.x,
      y: v.y,
      hp: v.hp,
      maxHp: v.maxHp,
      progress: v.progress,
      traits: [...v.traits],
      flying: v.flying,
      slowed: v.slowTicksLeft > 0,
      burning: v.burnTicksLeft > 0,
      shieldLeft: v.shieldLeft,
      stunned: false,
    }));

    const projectiles: ProjectileSnapshot[] = state.projectiles.map((p) => ({
      id: p.id,
      from: { x: p.fromX, y: p.fromY },
      to: { x: p.toX, y: p.toY },
      kind: p.kind,
    }));

    const events = state.pendingEvents;
    state.pendingEvents = [];

    return {
      tick: state.tick,
      phase: state.phase,
      waveIndex: state.waveIndex,
      buildTicksLeft: state.buildTicksLeft,
      gold: state.gold,
      castleHp: state.castleHp,
      waitingForFirstBuild: state.waitingForFirstBuild,
      heroes,
      villains,
      projectiles,
      events,
    };
  };

  const sim: Sim = {
    apply,
    step,
    snapshot,
    get done() {
      return state.done;
    },
  };

  return { sim, state };
};

export const createSim = (config: SimConfig): Sim =>
  createSimInternal(config, true).sim;

/**
 * Deterministically replays an `InputLog` against `config` and returns the final `RunResult`.
 * Rejects non-monotonic ticks, commands beyond `MAX_RUN_TICKS`, or illegal commands by throwing an Error.
 */
export const replay = (config: SimConfig, log: InputLog): RunResult => {
  let prevTick = 0;
  for (let i = 0; i < log.length; i += 1) {
    const entry = log[i];
    if (!entry) continue;
    if (!Number.isInteger(entry.tick) || entry.tick < 0) {
      throw new Error(`Invalid tick at log index ${i}: ${entry.tick}`);
    }
    if (entry.tick < prevTick) {
      throw new Error(
        `Non-monotonic tick at log index ${i}: ${entry.tick} < ${prevTick}`,
      );
    }
    if (entry.tick > MAX_RUN_TICKS) {
      throw new Error(
        `Command tick ${entry.tick} exceeds MAX_RUN_TICKS (${MAX_RUN_TICKS})`,
      );
    }
    prevTick = entry.tick;
  }

  const { sim, state } = createSimInternal(config, false);
  let logIndex = 0;

  while (!sim.done && state.tick < MAX_RUN_TICKS) {
    while (logIndex < log.length) {
      const entry = log[logIndex];
      if (!entry || entry.tick !== state.tick) break;

      const result = sim.apply(entry.cmd);
      if (!result.ok) {
        throw new Error(
          `Illegal command at tick ${entry.tick} (${entry.cmd.type}): ${result.reason}`,
        );
      }
      logIndex += 1;
    }

    if (sim.done) break;
    sim.step();
  }

  if (logIndex < log.length) {
    const nextEntry = log[logIndex];
    throw new Error(
      `Trailing command after simulation ended at tick ${state.tick} (command tick ${nextEntry?.tick ?? 'unknown'})`,
    );
  }

  const outcome = state.phase === 'victory' ? 'victory' : 'defeat';
  const score =
    state.castleHp * 1000 + state.gold + state.killedRaidCost * 10;

  return {
    outcome,
    castleHp: state.castleHp,
    goldRemaining: state.gold,
    killedRaidCost: state.killedRaidCost,
    hpLostWave8: state.hpLostWave8,
    waveReached: state.waveIndex,
    ticks: state.tick,
    score,
  };
};
