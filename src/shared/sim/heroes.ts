import {
  FUSED_HERO_STATS,
  HERO_STATS,
  MODIFIER_EFFECTS,
  type HeroCombatStats,
} from '../content/index';
import { SLOT_ADJACENCY } from '../content/map';
import type { FusedHeroId, HeroId, ModifierId, SlotIndex } from '../types';
import { BP_ONE, distSq, floorBp, isqrt } from './math';
import { slotPosition, type MilliPosition } from './path';
import type {
  HeroEntity,
  ProjectileEntity,
  ProjectileKind,
  SimContext,
  VillainEntity,
} from './types';
import { applyBurn, applyDamage, applySlow } from './villains';

const PROJECTILE_SPEED_PER_TICK = 500;

export const getHeroCombatStats = (
  hero: HeroId | FusedHeroId,
  promoted: boolean,
): HeroCombatStats => {
  switch (hero) {
    case 'ranger':
    case 'knight':
    case 'rogue':
    case 'frostMage':
    case 'pyromancer':
    case 'cleric':
      return promoted ? HERO_STATS[hero].promoted : HERO_STATS[hero].base;
    case 'flameArcher':
    case 'paladin':
    case 'stormSage':
    case 'shadowHunter':
      return FUSED_HERO_STATS[hero];
  }
};

export const getEffectiveRange = (range: number, modifier: ModifierId): number =>
  modifier === 'night' ? floorBp(range, MODIFIER_EFFECTS.night.rangeBp) : range;

export const getEffectiveAttackInterval = (
  slot: SlotIndex,
  baseInterval: number,
  heroes: readonly (HeroEntity | null)[],
): number => {
  if (baseInterval <= 0) return 0;

  const adjacentSlots = SLOT_ADJACENCY[slot] ?? [];
  let maxAuraBp = 0;

  for (const adjSlot of adjacentSlots) {
    const adjHero = heroes[adjSlot];
    if (!adjHero) continue;
    const adjStats = getHeroCombatStats(adjHero.hero, adjHero.promoted);
    if (adjStats.auraAttackSpeedBp && adjStats.auraAttackSpeedBp > maxAuraBp) {
      maxAuraBp = adjStats.auraAttackSpeedBp;
    }
  }

  if (maxAuraBp <= 0) return baseInterval;
  return Math.max(1, Math.floor((baseInterval * BP_ONE) / (BP_ONE + maxAuraBp)));
};

const getProjectileKind = (hero: HeroId | FusedHeroId): ProjectileKind => {
  switch (hero) {
    case 'frostMage':
      return 'frost';
    case 'pyromancer':
      return 'fire';
    case 'stormSage':
      return 'lightning';
    case 'ranger':
    case 'rogue':
    case 'knight':
    case 'cleric':
    case 'flameArcher':
    case 'paladin':
    case 'shadowHunter':
      return 'arrow';
  }
};

const findFirstTarget = (
  origin: MilliPosition,
  range: number,
  targetsAir: boolean,
  villains: readonly VillainEntity[],
  excludedIds?: ReadonlySet<number>,
): VillainEntity | null => {
  const rangeSq = range * range;
  let best: VillainEntity | null = null;

  for (const villain of villains) {
    if (!villain.alive || excludedIds?.has(villain.id)) continue;
    if (villain.flying && !targetsAir) continue;
    if (distSq(origin.x, origin.y, villain.x, villain.y) > rangeSq) continue;

    if (
      !best ||
      villain.progress > best.progress ||
      (villain.progress === best.progress && villain.id < best.id)
    ) {
      best = villain;
    }
  }

  return best;
};

type HeroAttackHandler = (
  ctx: SimContext,
  slot: SlotIndex,
  hero: HeroEntity,
  stats: HeroCombatStats,
  slotPos: MilliPosition,
) => boolean;

const executeCleaveAttack: HeroAttackHandler = (ctx, _slot, _hero, stats, slotPos) => {
  const cleaveRadius = getEffectiveRange(
    stats.cleaveRadius ?? stats.range,
    ctx.state.modifier,
  );
  const cleaveSq = cleaveRadius * cleaveRadius;
  const targets = ctx.state.villains.filter(
    (v) =>
      v.alive &&
      (!v.flying || stats.targetsAir) &&
      distSq(slotPos.x, slotPos.y, v.x, v.y) <= cleaveSq,
  );

  if (targets.length === 0) return false;

  const damageType = stats.damageType === 'magic' ? 'magic' : 'physical';
  const pierce = stats.piercesPhysicalImmunity ?? false;
  const extraGold = stats.extraGoldPerKill ?? 0;

  for (const target of targets) {
    applyDamage(ctx, target, stats.damage, damageType, pierce, extraGold);
  }
  return true;
};

const executeProjectileAttack: HeroAttackHandler = (ctx, _slot, hero, stats, slotPos) => {
  const effectiveRange = getEffectiveRange(stats.range, ctx.state.modifier);
  const target = findFirstTarget(slotPos, effectiveRange, stats.targetsAir, ctx.state.villains);
  if (!target) return false;

  const dist = isqrt(distSq(slotPos.x, slotPos.y, target.x, target.y));
  const baseTravelTicks = Math.max(
    1,
    Math.floor((dist + PROJECTILE_SPEED_PER_TICK - 1) / PROJECTILE_SPEED_PER_TICK),
  );
  const arrowCount = stats.arrows ?? 1;
  const kind = getProjectileKind(hero.hero);
  const damageType = stats.damageType === 'magic' ? 'magic' : 'physical';

  for (let i = 0; i < arrowCount; i += 1) {
    const id = ctx.state.nextEntityId;
    ctx.state.nextEntityId += 1;

    ctx.state.projectiles.push({
      id,
      kind,
      originX: slotPos.x,
      originY: slotPos.y,
      fromX: slotPos.x,
      fromY: slotPos.y,
      toX: target.x,
      toY: target.y,
      targetId: target.id,
      ticksElapsed: 0,
      totalTicks: baseTravelTicks + i,
      damage: stats.damage,
      damageType,
      targetsAir: stats.targetsAir,
      piercesPhysicalImmunity: stats.piercesPhysicalImmunity ?? false,
      extraGoldPerKill: stats.extraGoldPerKill ?? 0,
      chainJumps: stats.chainJumps ?? 0,
      chainRange: stats.chainRange ?? 0,
      aoeRadius: stats.aoeRadius ?? 0,
      slow: stats.slow
        ? {
            bp: stats.slow.bp,
            durationTicks: stats.slow.durationTicks,
            radius: stats.slow.radius ?? 0,
          }
        : null,
      burn: stats.burn
        ? {
            damagePerSecond: stats.burn.damagePerSecond,
            durationTicks: stats.burn.durationTicks,
          }
        : null,
    });
  }

  return true;
};

const HERO_ATTACK_HANDLERS: Partial<Record<HeroId | FusedHeroId, HeroAttackHandler>> = {
  knight: executeCleaveAttack,
  paladin: executeCleaveAttack,
  ranger: executeProjectileAttack,
  rogue: executeProjectileAttack,
  frostMage: executeProjectileAttack,
  pyromancer: executeProjectileAttack,
  flameArcher: executeProjectileAttack,
  shadowHunter: executeProjectileAttack,
  stormSage: executeProjectileAttack,
  // Support-only heroes (e.g. cleric) have no attack handler.
};

export const tickHero = (ctx: SimContext, slot: SlotIndex, hero: HeroEntity): void => {
  if (hero.stunTicksLeft > 0) {
    hero.stunTicksLeft -= 1;
    return;
  }

  if (hero.cooldown > 0) {
    hero.cooldown -= 1;
  }

  if (hero.cooldown > 0) return;

  const stats = getHeroCombatStats(hero.hero, hero.promoted);
  if (stats.attackIntervalTicks <= 0 || stats.damageType === 'support') return;

  const handler = HERO_ATTACK_HANDLERS[hero.hero];
  if (!handler) return;

  const slotPos = slotPosition(slot);
  const attacked = handler(ctx, slot, hero, stats, slotPos);
  if (attacked) {
    hero.cooldown = getEffectiveAttackInterval(
      slot,
      stats.attackIntervalTicks,
      ctx.state.heroes,
    );
  }
};

export const resolveProjectileImpact = (ctx: SimContext, proj: ProjectileEntity): void => {
  const primary =
    ctx.state.villains.find((v) => v.id === proj.targetId && v.alive) ?? null;

  if (proj.aoeRadius > 0) {
    const aoeSq = proj.aoeRadius * proj.aoeRadius;
    const targets = ctx.state.villains.filter((villain) =>
      villain.alive && (!villain.flying || proj.targetsAir) &&
      distSq(proj.toX, proj.toY, villain.x, villain.y) <= aoeSq,
    );
    for (const villain of targets) {
      applyDamage(
        ctx,
        villain,
        proj.damage,
        proj.damageType,
        proj.piercesPhysicalImmunity,
        proj.extraGoldPerKill,
      );
      if (villain.alive && proj.burn) {
        applyBurn(villain, proj.burn.damagePerSecond, proj.burn.durationTicks);
      }
    }
  } else if (primary) {
    applyDamage(
      ctx,
      primary,
      proj.damage,
      proj.damageType,
      proj.piercesPhysicalImmunity,
      proj.extraGoldPerKill,
    );
    if (primary.alive && proj.burn) {
      applyBurn(primary, proj.burn.damagePerSecond, proj.burn.durationTicks);
    }
    if (proj.chainJumps > 0) {
      const hitIds = new Set([primary.id]);
      let origin = primary;
      for (let jump = 0; jump < proj.chainJumps; jump += 1) {
        const target = findFirstTarget(
          origin, proj.chainRange, proj.targetsAir, ctx.state.villains, hitIds,
        );
        if (!target) break;
        applyDamage(
          ctx, target, proj.damage, proj.damageType, proj.piercesPhysicalImmunity, proj.extraGoldPerKill,
        );
        hitIds.add(target.id);
        origin = target;
      }
    }
  }

  if (proj.slow) {
    if (proj.slow.radius > 0) {
      const slowSq = proj.slow.radius * proj.slow.radius;
      for (const villain of ctx.state.villains) {
        if (!villain.alive) continue;
        if (villain.flying && !proj.targetsAir) continue;
        if (distSq(proj.toX, proj.toY, villain.x, villain.y) > slowSq) continue;
        applySlow(villain, proj.slow.bp, proj.slow.durationTicks);
      }
    } else if (primary && primary.alive) {
      applySlow(primary, proj.slow.bp, proj.slow.durationTicks);
    }
  }
};
