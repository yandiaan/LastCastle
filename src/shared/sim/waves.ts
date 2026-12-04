import { MODIFIER_EFFECTS, isBoss } from '../content/index';
import type { ModifierId, SpawnSpec, WaveSpec } from '../types';
import { BP_ONE } from './math';

export const SPAWN_INTERVAL_TICKS = 30;

/**
 * Expands a wave's spawn list according to the active daily modifier.
 * Swarm increases non-boss unit count by +40% (rounded proportionally) without duplicating bosses.
 */
export const buildWaveSpawns = (wave: WaveSpec, modifier: ModifierId): SpawnSpec[] => {
  if (modifier !== 'swarm') {
    return wave.units.map((spec) => ({ unit: spec.unit, traits: [...spec.traits] }));
  }

  const extraBp = MODIFIER_EFFECTS.swarm.countBp - BP_ONE;
  const result: SpawnSpec[] = [];
  let acc = BP_ONE / 2;

  for (const spec of wave.units) {
    result.push({ unit: spec.unit, traits: [...spec.traits] });
    if (!isBoss(spec.unit)) {
      acc += extraBp;
      while (acc >= BP_ONE) {
        acc -= BP_ONE;
        result.push({ unit: spec.unit, traits: [...spec.traits] });
      }
    }
  }

  return result;
};
