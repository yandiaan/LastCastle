import {
  BOSS_IDS,
  FUSED_HERO_STATS,
  FUSION_FEE,
  FUSION_RECIPES,
  HERO_IDS,
  HERO_STATS,
  isBoss,
  TRAIT_EFFECTS,
  TRAIT_IDS,
  TRAIT_RAID_COST,
  UNIT_RAID_COST,
  VILLAIN_IDS,
  VILLAIN_STATS,
  type HeroCombatStats,
} from '../../../shared/content';
import { isFusedHeroId } from '../../../shared/sim/fusion';
import { TICKS_PER_SECOND, type FusedHeroId, type HeroId, type TraitId, type UnitId } from '../../../shared/types';
import { HERO_INFO } from '../../screens/heroInfo';
import { TRAIT_META, UNIT_META } from '../../screens/raid/portraits';
import type { IconName } from '../../ui/icons';

type Stat = { label: string; value: string; icon: IconName | undefined };
type Story = { role: string; description: string };
type EntryDetails = Story & { name: string; stats: readonly Stat[] };
type HeroEntry = EntryDetails & { kind: 'hero'; id: HeroId };
type FusionEntry = EntryDetails & { kind: 'fusion'; id: FusedHeroId; recipe: readonly [HeroId, HeroId] };
type VillainEntry = EntryDetails & { kind: 'villain'; id: UnitId };
type TraitEntry = EntryDetails & { kind: 'trait'; id: TraitId };
export type WikiEntry = HeroEntry | FusionEntry | VillainEntry | TraitEntry;

const heroStories: Record<HeroId | FusedHeroId, Story> = {
  ranger: { role: 'Archer', description: 'The watchtower marksman can thread an arrow through a keyhole. Locksmiths hate this trick.' },
  knight: { role: 'Fighter', description: 'A walking tin can with a sword wide enough to clear a tavern table.' },
  rogue: { role: 'Skirmisher', description: 'The castle pays by the head. The Rogue also checks the pockets.' },
  frostMage: { role: 'Mage', description: 'A snow day sounds fun until the snow starts aiming back.' },
  pyromancer: { role: 'Mage', description: 'The castle hired a fire warden. The first thing they did was set the wardrobe alight.' },
  cleric: { role: 'Support', description: 'Rings the chapel bell so fast the whole garrison picks up the tempo.' },
  flameArcher: { role: 'Archer', description: 'Keeps the quiver beside the campfire. Any closer and the arrows would shoot themselves.' },
  paladin: { role: 'Guardian', description: 'Swore an oath to protect every brick in the castle. Even the ugly ones.' },
  stormSage: { role: 'Mage', description: 'Bottled a thunderstorm and lost the cork.' },
  shadowHunter: { role: 'Skirmisher', description: 'The only bounty hunter in town who takes jobs at the haunted tavern.' },
};

const villainStories: Record<UnitId, Story> = {
  goblin: { role: 'Raider', description: 'Brought a rusty blade to a castle siege. It was on sale.' },
  wolfRider: { role: 'Cavalry', description: 'The rider yells the orders. The wolf picks which ones to follow.' },
  imp: { role: 'Flier', description: 'Found a loophole in the drawbridge rules and flew right over it.' },
  skeletonBrute: { role: 'Tank', description: 'Puts its back into every swing. The spare vertebrae are in its pouch.' },
  orcShieldbearer: { role: 'Tank', description: 'Stole a castle door and decided the handle made a fine shield grip.' },
  ghost: { role: 'Specter', description: 'Still haunts the gatehouse after being refused an extended checkout.' },
  slime: { role: 'Splitter', description: 'Cut a slime in half and you get twice the cleanup.' },
  darkPriest: { role: 'Healer', description: 'Tends to the horde with a hymn and the bedside manner of a wet bat.' },
  necromancer: { role: 'Boss', description: 'Lugs a staff full of bad omens. The goblins follow for the snacks.' },
  ogreWarlord: { role: 'Boss', description: 'Can shake the dust off a tower without ever touching the stones.' },
};

const traitDescriptions: Record<TraitId, string> = {
  swift: 'These boots have somewhere to be. The villain just goes along for the ride.',
  armored: 'A little extra plate makes a satisfying clang at the gate.',
  shielded: 'A pocket-sized ward for villains who expect a rough welcome.',
  regenerating: 'A dab of troll moss keeps the horde marching.',
};

const damageTypes: Record<HeroCombatStats['damageType'], string> = {
  physical: 'Physical',
  magic: 'Magic',
  support: 'Support',
};

const stat = (label: string, value: string | number, icon?: IconName): Stat =>
  ({ label, value: String(value), icon });
const tiles = (milliTiles: number): number => milliTiles / 1000;
const seconds = (ticks: number): number => Number((ticks / TICKS_PER_SECOND).toFixed(2));
const percent = (bp: number): number => bp / 100;
const yesNo = (value: boolean): string => value ? 'Yes' : 'No';

function heroSpecial(combat: HeroCombatStats): string {
  const effects: string[] = [];
  if (combat.arrows && combat.arrows > 1) effects.push(`${combat.arrows} arrows per attack`);
  if (combat.cleaveRadius) effects.push(`Cleave (${tiles(combat.cleaveRadius)} tiles)`);
  if (combat.aoeRadius) effects.push(`Splash (${tiles(combat.aoeRadius)} tiles)`);
  if (combat.slow) effects.push(`Slows ${percent(combat.slow.bp)}% for ${seconds(combat.slow.durationTicks)} s`);
  if (combat.burn) {
    effects.push(`Burns for ${combat.burn.damagePerSecond} damage/s for ${seconds(combat.burn.durationTicks)} s, ignoring armor`);
  }
  if (combat.auraAttackSpeedBp) effects.push(`+${percent(combat.auraAttackSpeedBp)}% attack speed to adjacent heroes`);
  if (combat.extraGoldPerKill) effects.push(`+${combat.extraGoldPerKill} gold per kill`);
  if (combat.piercesPhysicalImmunity) effects.push('Hits physically immune enemies');
  if (combat.chainJumps && combat.chainRange) {
    effects.push(`${combat.chainJumps} lightning jumps (${tiles(combat.chainRange)} tiles)`);
  }
  if (combat.castleHeal) {
    effects.push(`Repairs ${combat.castleHeal.hpPerWave} castle HP per wave (max ${combat.castleHeal.maxPerRun} per run)`);
  }
  return effects.join(' · ') || 'None';
}

function heroStats(combat: HeroCombatStats): Stat[] {
  return [
    stat('Damage', combat.damage),
    stat('Range', `${tiles(combat.range)} tiles`),
    stat('Attack speed', combat.attackIntervalTicks ? `${seconds(combat.attackIntervalTicks)} s / hit` : 'No attack'),
    stat('Damage type', damageTypes[combat.damageType], combat.damageType === 'support' ? undefined : combat.damageType),
    stat('Targets air', yesNo(combat.targetsAir), 'air'),
    stat('Special', heroSpecial(combat)),
  ];
}

function villainSpecial(unit: (typeof VILLAIN_STATS)[UnitId]): string {
  if (unit.split) return `Splits into ${unit.split.count} slimes with ${unit.split.hp} HP each`;
  if (unit.heal) return `Heals allies for ${unit.heal.hpPerSecond} HP/s within ${tiles(unit.heal.radius)} tiles`;
  if (unit.summon) return `Summons ${UNIT_META[unit.summon.unit].name} every ${seconds(unit.summon.intervalTicks)} s`;
  if (unit.stomp) {
    return `Stuns heroes within ${tiles(unit.stomp.radius)} tiles for ${seconds(unit.stomp.stunTicks)} s every ${seconds(unit.stomp.intervalTicks)} s`;
  }
  return 'None';
}

const traitEffects: Record<TraitId, string> = {
  swift: `Speed ×${TRAIT_EFFECTS.swift.speedBp / 10_000}`,
  armored: `+${TRAIT_EFFECTS.armored.bonusArmor} armor`,
  shielded: `Absorbs the first ${TRAIT_EFFECTS.shielded.shieldHp} damage`,
  regenerating: `Heals ${percent(TRAIT_EFFECTS.regenerating.regenMaxHpBpPerSecond)}% max HP/s`,
};

export const wikiEntries = {
  heroes: HERO_IDS.map((id): HeroEntry => ({
    kind: 'hero',
    id,
    name: HERO_INFO[id].name,
    ...heroStories[id],
    stats: [stat('Cost', `${HERO_STATS[id].cost} gold`, 'gold'), ...heroStats(HERO_STATS[id].base)],
  })),
  fusions: Object.keys(FUSED_HERO_STATS).filter(isFusedHeroId).map((id): FusionEntry => ({
    kind: 'fusion',
    id,
    name: FUSED_HERO_STATS[id].name,
    ...heroStories[id],
    recipe: FUSION_RECIPES[id],
    stats: [stat('Fusion fee', `${FUSION_FEE} gold`, 'gold'), ...heroStats(FUSED_HERO_STATS[id])],
  })),
  villains: [...VILLAIN_IDS, ...BOSS_IDS].map((id): VillainEntry => {
    const unit = VILLAIN_STATS[id];
    return {
      kind: 'villain',
      id,
      name: UNIT_META[id].name,
      ...villainStories[id],
      stats: [
        stat('HP', unit.hp, 'heart'),
        stat('Speed', `${tiles(unit.speedPerSecond)} tiles/s`),
        stat('Armor', unit.armor, 'armor'),
        stat('Leak damage', unit.leakDamage),
        stat('Raid cost', `${UNIT_RAID_COST[id]} pts`, isBoss(id) ? 'crown' : undefined),
        stat('Flying', yesNo(unit.flying), 'air'),
        stat('Physical immune', yesNo(unit.physicalImmune), 'ghost'),
        stat('Special', villainSpecial(unit)),
      ],
    };
  }),
  traits: TRAIT_IDS.map((id): TraitEntry => ({
    kind: 'trait',
    id,
    name: id === 'regenerating' ? 'Regenerating' : TRAIT_META[id].name,
    role: 'Elite trait',
    description: traitDescriptions[id],
    stats: [stat('Raid cost', `+${TRAIT_RAID_COST[id]} pts`), stat('Effect', traitEffects[id])],
  })),
};
