import { FUSION_FEE, FUSION_RECIPES } from '../content/index';
import { SLOT_ADJACENCY } from '../content/map';
import type { FusedHeroId, SlotIndex } from '../types';
import type { HeroSnapshot, SimSnapshot } from './index';

type FusionSlot = Pick<HeroSnapshot, 'hero' | 'promoted'> | null;
type FusionBoard = Pick<SimSnapshot, 'gold' | 'phase'> & { heroes: readonly FusionSlot[] };

export const isFusedHeroId = (id: string): id is FusedHeroId => Object.hasOwn(FUSION_RECIPES, id);

export const getFusionResult = (
  heroes: readonly FusionSlot[],
  slot: SlotIndex,
  partner: SlotIndex,
): FusedHeroId | null => {
  if (!SLOT_ADJACENCY[slot]?.includes(partner)) return null;
  const first = heroes[slot];
  const second = heroes[partner];
  if (!first?.promoted || !second?.promoted) return null;

  for (const [result, [left, right]] of Object.entries(FUSION_RECIPES)) {
    if ((first.hero === left && second.hero === right) || (first.hero === right && second.hero === left)) {
      if (isFusedHeroId(result)) return result;
    }
  }
  return null;
};

/** Returns adjacent promoted recipe partners the player can afford to fuse now. */
export const getFusablePartners = (
  { heroes, gold, phase }: FusionBoard,
  slot: SlotIndex,
): SlotIndex[] => {
  if (gold < FUSION_FEE || phase === 'victory' || phase === 'defeat') return [];
  return (SLOT_ADJACENCY[slot] ?? []).filter((partner) => getFusionResult(heroes, slot, partner) !== null);
};
