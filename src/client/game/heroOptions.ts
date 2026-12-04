import { FUSED_HERO_STATS, FUSION_FEE, FUSION_RECIPES, HERO_STATS, SELL_REFUND_BP } from '../../shared/content';
import type { HeroSnapshot } from '../../shared/sim';
import type { FusedHeroId, HeroId } from '../../shared/types';

function isFused(id: HeroId | FusedHeroId): id is FusedHeroId {
  return Object.hasOwn(FUSED_HERO_STATS, id);
}

export function heroName({ hero, promoted }: HeroSnapshot): string {
  if (isFused(hero)) return FUSED_HERO_STATS[hero].name;
  return promoted ? HERO_STATS[hero].promotedName : HERO_STATS[hero].name;
}

export function promoteCost({ hero, promoted }: HeroSnapshot): number | undefined {
  if (!promoted && !isFused(hero)) return HERO_STATS[hero].promoteCost;
}

export function sellRefund({ hero, promoted }: HeroSnapshot): number {
  const spent = isFused(hero)
    ? FUSION_RECIPES[hero].reduce((total, id) => total + HERO_STATS[id].cost + HERO_STATS[id].promoteCost, FUSION_FEE)
    : HERO_STATS[hero].cost + (promoted ? HERO_STATS[hero].promoteCost : 0);
  return Math.floor(spent * SELL_REFUND_BP / 10_000);
}
