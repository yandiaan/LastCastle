import {
  BUILD_PHASE_TICKS, EARLY_START_GOLD_PER_SECOND, EARLY_START_MAX_GOLD, HERO_STATS,
  MODIFIER_EFFECTS, STARTING_GOLD, VILLAIN_STATS, WAVE_BONUS_BASE_GOLD,
  WAVE_BONUS_GOLD_PER_WAVE, raidCost,
} from '../../../shared/content';
import { MILLI_TILES_PER_TILE, PATH_WAYPOINTS } from '../../../shared/content/map';
import type { HeroSnapshot, Sim, SimConfig, SimSnapshot, VillainSnapshot } from '../../../shared/sim';
import { CASTLE_MAX_HP, SLOT_COUNT, TICKS_PER_SECOND, WAVE_COUNT } from '../../../shared/types';
import type { RunResult } from '../../../shared/types';
import { promoteCost, sellRefund } from '../heroOptions';

const path = PATH_WAYPOINTS.flatMap((tile, index) => {
  const next = PATH_WAYPOINTS[index + 1];
  if (!next) return [tile];
  const length = Math.abs(tile.x - next.x) + Math.abs(tile.y - next.y);
  return Array.from({ length }, (_, offset) => ({
    x: tile.x + Math.sign(next.x - tile.x) * offset,
    y: tile.y + Math.sign(next.y - tile.y) * offset,
  }));
});

/** Local UI fixture. Combat is reduced to a single checkpoint along the path. */
export function createFakeSim(config: SimConfig): Sim & { readonly result: RunResult | undefined } {
  let tick = 0;
  let waveTick = 0;
  let waveIndex = 1;
  let buildTicksLeft = BUILD_PHASE_TICKS;
  let phase: SimSnapshot['phase'] = 'build';
  let gold = STARTING_GOLD + (config.modifier === 'blessing' ? MODIFIER_EFFECTS.blessing.extraStartingGold : 0);
  let castleHp = CASTLE_MAX_HP;
  let hpLostWave8 = 0;
  let killedRaidCost = 0;
  let waitingForFirstBuild = config.isTutorial;
  const heroes = Array<HeroSnapshot | null>(SLOT_COUNT).fill(null);
  const resolved = new Set<number>();
  let villains: VillainSnapshot[] = [];

  function startWave(): void {
    gold += Math.min(
      EARLY_START_MAX_GOLD,
      Math.floor(buildTicksLeft / TICKS_PER_SECOND) * EARLY_START_GOLD_PER_SECOND,
    );
    buildTicksLeft = 0;
    waveTick = 0;
    resolved.clear();
    phase = 'wave';
  }

  const sim: Sim & { readonly result: RunResult | undefined } = {
    get done() {
      return phase === 'victory' || phase === 'defeat';
    },
    get result() {
      if (phase !== 'victory' && phase !== 'defeat') return undefined;
      return {
        outcome: phase, castleHp, goldRemaining: gold, killedRaidCost, hpLostWave8,
        waveReached: waveIndex, ticks: tick, score: castleHp * 1000 + gold + killedRaidCost * 10,
      };
    },
    snapshot() {
      return {
        tick, phase, waveIndex, buildTicksLeft, gold, castleHp, waitingForFirstBuild,
        heroes: heroes.slice(), villains, projectiles: [], events: [],
      };
    },
    apply(cmd) {
      if (sim.done) return { ok: false, reason: 'The siege is over.' };
      if (cmd.type === 'startWave') {
        if (phase !== 'build') return { ok: false, reason: 'The wave has started.' };
        if (waitingForFirstBuild) return { ok: false, reason: 'Build your first hero.' };
        startWave();
        return { ok: true };
      }
      const hero = heroes[cmd.slot];
      if (hero === undefined) return { ok: false, reason: 'Unknown slot.' };
      switch (cmd.type) {
        case 'build': {
          const { cost } = HERO_STATS[cmd.hero];
          if (hero || !config.heroes.includes(cmd.hero) || gold < cost) {
            return { ok: false, reason: 'Hero unavailable.' };
          }
          gold -= cost;
          heroes[cmd.slot] = { hero: cmd.hero, promoted: false, cooldown: 0, fusablePartners: [] };
          waitingForFirstBuild = false;
          return { ok: true };
        }
        case 'promote': {
          if (!hero) return { ok: false, reason: 'Slot is empty.' };
          const cost = promoteCost(hero);
          if (cost === undefined) return { ok: false, reason: 'Promotion unavailable.' };
          if (gold < cost) return { ok: false, reason: 'Not enough gold.' };
          gold -= cost;
          heroes[cmd.slot] = { ...hero, promoted: true };
          return { ok: true };
        }
        case 'sell':
          if (!hero) return { ok: false, reason: 'Slot is empty.' };
          gold += sellRefund(hero);
          heroes[cmd.slot] = null;
          return { ok: true };
        case 'fuse':
          return { ok: false, reason: 'Fusion unavailable.' };
      }
    },
    step() {
      if (sim.done) return;
      tick++;
      if (phase === 'build') {
        if (!waitingForFirstBuild && --buildTicksLeft === 0) startWave();
        return;
      }

      waveTick++;
      const units = config.waves[waveIndex - 1]?.units ?? [];
      const end = (path.length - 1) * MILLI_TILES_PER_TILE;
      villains = units.flatMap((spawn, index) => {
        const progress = (waveTick - index * 12 - 1) * 500;
        if (progress < 0 || resolved.has(index)) return [];

        const stats = VILLAIN_STATS[spawn.unit];
        const canHit = config.heroes.some((id) =>
          heroes.some((hero) => hero?.hero === id) &&
          HERO_STATS[id].base.damage > 0 &&
          (!stats.flying || HERO_STATS[id].base.targetsAir) &&
          (!stats.physicalImmune || HERO_STATS[id].base.damageType === 'magic'),
        );
        if (canHit && progress >= 18000) {
          resolved.add(index);
          gold += stats.bounty;
          killedRaidCost += raidCost(spawn);
          return [];
        }
        if (progress >= end) {
          resolved.add(index);
          const damage = Math.min(castleHp, stats.leakDamage);
          castleHp -= damage;
          if (waveIndex === WAVE_COUNT) hpLostWave8 += damage;
          return [];
        }

        const tileIndex = Math.floor(progress / MILLI_TILES_PER_TILE);
        const from = path[tileIndex];
        const to = path[tileIndex + 1];
        if (!from || !to) return [];
        const offset = progress % MILLI_TILES_PER_TILE;
        return [{
          id: (waveIndex - 1) * 100 + index, unit: spawn.unit, progress,
          x: from.x * MILLI_TILES_PER_TILE + MILLI_TILES_PER_TILE / 2 + (to.x - from.x) * offset,
          y: from.y * MILLI_TILES_PER_TILE + MILLI_TILES_PER_TILE / 2 + (to.y - from.y) * offset,
          traits: spawn.traits, flying: stats.flying, hp: stats.hp, maxHp: stats.hp,
          slowed: false, burning: false, shieldLeft: 0, stunned: false,
        }];
      });
      if (castleHp === 0) phase = 'defeat';
      else if (resolved.size === units.length) {
        gold += WAVE_BONUS_BASE_GOLD + WAVE_BONUS_GOLD_PER_WAVE * waveIndex;
        if (waveIndex === WAVE_COUNT) phase = 'victory';
        else {
          waveIndex++;
          buildTicksLeft = BUILD_PHASE_TICKS;
          phase = 'build';
        }
      }
    },
  };
  return sim;
}
