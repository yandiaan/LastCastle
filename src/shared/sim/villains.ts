import {
  MODIFIER_EFFECTS,
  TRAIT_EFFECTS,
  VILLAIN_STATS,
  raidCost,
} from '../content/index';
import { TICKS_PER_SECOND, type ModifierId, type SpawnSpec, type TraitId, type UnitId } from '../types';
import { BP_ONE, floorBp, roundBp } from './math';
import { TOTAL_PATH_LENGTH, positionAtProgress } from './path';
import type { SimContext, VillainEntity } from './types';

export type DamageType = 'physical' | 'magic' | 'burn';

type VillainBehavior = Readonly<{
  onTick?: (ctx: SimContext, villain: VillainEntity) => void;
  onDeath?: (ctx: SimContext, villain: VillainEntity) => void;
}>;

const VILLAIN_BEHAVIORS: Partial<Record<UnitId, VillainBehavior>> = {
  necromancer: {
    onTick: (ctx, villain) => {
      const summonSpec = VILLAIN_STATS.necromancer.summon;
      if (!summonSpec || !villain.alive) return;
      villain.summonCooldown -= 1;
      if (villain.summonCooldown <= 0) {
        villain.summonCooldown = summonSpec.intervalTicks;
        const summonProgress = Math.max(0, villain.progress - 500);
        const summoned = ctx.spawnVillain(
          { unit: summonSpec.unit, traits: [] },
          summonProgress,
          true,
        );
        ctx.emit({
          type: 'summon',
          id: summoned.id,
          unit: summoned.unit,
          summonerId: villain.id,
          x: summoned.x,
          y: summoned.y,
        });
      }
    },
  },
};

type TraitBehavior = Readonly<{
  onTick?: (ctx: SimContext, villain: VillainEntity) => void;
}>;

const TRAIT_BEHAVIORS: Partial<Record<TraitId, TraitBehavior>> = {
  // Regenerating (A-11) and other tick-based traits plug in here.
};

export const createVillainEntity = (
  id: number,
  spec: SpawnSpec,
  progress: number,
  isSummoned: boolean,
  modifier: ModifierId,
): VillainEntity => {
  const stats = VILLAIN_STATS[spec.unit];
  const maxHp =
    modifier === 'swarm'
      ? Math.max(1, roundBp(stats.hp, MODIFIER_EFFECTS.swarm.hpBp))
      : stats.hp;

  let armor = stats.armor + (modifier === 'ironTide' ? MODIFIER_EFFECTS.ironTide.bonusArmor : 0);
  let baseSpeedPerSecond = stats.speedPerSecond;
  let shieldLeft = 0;

  for (const trait of spec.traits) {
    if (trait === 'swift') {
      baseSpeedPerSecond = floorBp(baseSpeedPerSecond, TRAIT_EFFECTS.swift.speedBp);
    } else if (trait === 'armored') {
      armor += TRAIT_EFFECTS.armored.bonusArmor;
    } else if (trait === 'shielded') {
      shieldLeft += TRAIT_EFFECTS.shielded.shieldHp;
    }
  }

  const bounty =
    modifier === 'goldRush'
      ? roundBp(stats.bounty, MODIFIER_EFFECTS.goldRush.bountyBp)
      : stats.bounty;

  const clampedProgress = Math.max(0, Math.min(TOTAL_PATH_LENGTH, progress));
  const pos = positionAtProgress(clampedProgress);

  return {
    id,
    unit: spec.unit,
    traits: [...spec.traits],
    hp: maxHp,
    maxHp,
    armor,
    baseSpeedPerSecond,
    bounty,
    raidCost: isSummoned ? 0 : raidCost(spec),
    flying: stats.flying,
    physicalImmune: stats.physicalImmune,
    leakDamage: stats.leakDamage,
    progress: clampedProgress,
    moveRemainder: 0,
    x: pos.x,
    y: pos.y,
    shieldLeft,
    slowBp: 0,
    slowTicksLeft: 0,
    burnDamagePerSecond: 0,
    burnTicksLeft: 0,
    burnRemainder: 0,
    regenRemainder: 0,
    summonCooldown: stats.summon ? stats.summon.intervalTicks : 0,
    stompCooldown: stats.stomp ? stats.stomp.intervalTicks : 0,
    healCooldown: stats.heal ? TICKS_PER_SECOND : 0,
    alive: true,
  };
};

export const getEffectiveSpeedPerSecond = (
  villain: VillainEntity,
  modifier: ModifierId,
): number => {
  let speed = villain.baseSpeedPerSecond;
  if (modifier === 'haste') {
    speed = floorBp(speed, MODIFIER_EFFECTS.haste.speedBp);
  }
  if (villain.slowTicksLeft > 0 && villain.slowBp > 0) {
    speed = floorBp(speed, Math.max(0, BP_ONE - villain.slowBp));
  }
  return speed;
};

export const applySlow = (
  villain: VillainEntity,
  bp: number,
  durationTicks: number,
): void => {
  if (!villain.alive || bp <= 0 || durationTicks <= 0) return;
  if (bp >= villain.slowBp || villain.slowTicksLeft <= 0) {
    villain.slowBp = bp;
    villain.slowTicksLeft = Math.max(villain.slowTicksLeft, durationTicks);
  }
};

export const applyBurn = (
  villain: VillainEntity,
  damagePerSecond: number,
  durationTicks: number,
): void => {
  if (!villain.alive || damagePerSecond <= 0 || durationTicks <= 0) return;
  if (damagePerSecond >= villain.burnDamagePerSecond || villain.burnTicksLeft <= 0) {
    villain.burnDamagePerSecond = damagePerSecond;
    villain.burnTicksLeft = Math.max(villain.burnTicksLeft, durationTicks);
  }
};

const killVillain = (
  ctx: SimContext,
  villain: VillainEntity,
  extraGoldPerKill: number,
): void => {
  if (!villain.alive) return;
  villain.alive = false;
  villain.hp = 0;

  ctx.state.gold += villain.bounty + extraGoldPerKill;
  ctx.state.killedRaidCost += villain.raidCost;
  ctx.emit({
    type: 'death',
    id: villain.id,
    unit: villain.unit,
    x: villain.x,
    y: villain.y,
  });

  const behavior = VILLAIN_BEHAVIORS[villain.unit];
  if (behavior?.onDeath) {
    behavior.onDeath(ctx, villain);
  }
};

export const applyDamage = (
  ctx: SimContext,
  villain: VillainEntity,
  rawDamage: number,
  damageType: DamageType,
  piercesPhysicalImmunity: boolean,
  extraGoldPerKill: number,
): void => {
  if (!villain.alive) return;

  if (damageType === 'physical' && villain.physicalImmune && !piercesPhysicalImmunity) {
    ctx.emit({ type: 'hit', id: villain.id, damage: 0, x: villain.x, y: villain.y });
    return;
  }

  const mitigated =
    damageType === 'physical' ? Math.max(1, rawDamage - villain.armor) : rawDamage;

  let hpDamage = mitigated;
  if (villain.shieldLeft > 0) {
    const absorbed = Math.min(villain.shieldLeft, mitigated);
    villain.shieldLeft -= absorbed;
    hpDamage = mitigated - absorbed;
  }

  villain.hp -= hpDamage;
  ctx.emit({ type: 'hit', id: villain.id, damage: hpDamage, x: villain.x, y: villain.y });

  if (villain.hp <= 0) {
    killVillain(ctx, villain, extraGoldPerKill);
  }
};

export const tickVillainEffects = (ctx: SimContext, villain: VillainEntity): void => {
  if (!villain.alive) return;

  if (villain.burnTicksLeft > 0) {
    villain.burnTicksLeft -= 1;
    villain.burnRemainder += villain.burnDamagePerSecond;
    const burnDamage = Math.floor(villain.burnRemainder / TICKS_PER_SECOND);
    villain.burnRemainder -= burnDamage * TICKS_PER_SECOND;
    if (burnDamage > 0) {
      applyDamage(ctx, villain, burnDamage, 'burn', true, 0);
    }
    if (villain.burnTicksLeft === 0) {
      villain.burnDamagePerSecond = 0;
      villain.burnRemainder = 0;
    }
  }

  if (!villain.alive) return;

  if (villain.slowTicksLeft > 0) {
    villain.slowTicksLeft -= 1;
    if (villain.slowTicksLeft === 0) {
      villain.slowBp = 0;
    }
  }
};

export const tickVillainSpecials = (ctx: SimContext, villain: VillainEntity): void => {
  if (!villain.alive) return;

  const behavior = VILLAIN_BEHAVIORS[villain.unit];
  if (behavior?.onTick) {
    behavior.onTick(ctx, villain);
  }

  for (const trait of villain.traits) {
    const traitBehavior = TRAIT_BEHAVIORS[trait];
    if (traitBehavior?.onTick) {
      traitBehavior.onTick(ctx, villain);
    }
  }
};
