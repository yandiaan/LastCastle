// Display metadata for heroes, daily modifiers, and placeholder unit portraits (PRD §2.4).
import { HERO_COST, isBoss } from '../../shared/content';
import type { HeroId, ModifierId, UnitId } from '../../shared/types';
import { h } from '../ui/dom';
import { PALETTE, type PaletteHex } from '../ui/palette';

export type HeroDamageDisplay = 'physical' | 'magic' | 'support';

export type HeroDisplayInfo = {
  id: HeroId;
  name: string;
  cost: number;
  damageType: HeroDamageDisplay;
  hitsAir: boolean;
  roleSummary: string;
};

export const HERO_INFO: Record<HeroId, HeroDisplayInfo> = {
  rogue: {
    id: 'rogue',
    name: 'Rogue',
    cost: HERO_COST.rogue,
    damageType: 'physical',
    hitsAir: true,
    roleSummary: '+Gold per kill',
  },
  ranger: {
    id: 'ranger',
    name: 'Ranger',
    cost: HERO_COST.ranger,
    damageType: 'physical',
    hitsAir: true,
    roleSummary: 'Fast longbow',
  },
  knight: {
    id: 'knight',
    name: 'Knight',
    cost: HERO_COST.knight,
    damageType: 'physical',
    hitsAir: false,
    roleSummary: 'Melee cleave',
  },
  frostMage: {
    id: 'frostMage',
    name: 'Frost Mage',
    cost: HERO_COST.frostMage,
    damageType: 'magic',
    hitsAir: true,
    roleSummary: 'Slows 35%',
  },
  cleric: {
    id: 'cleric',
    name: 'Cleric',
    cost: HERO_COST.cleric,
    damageType: 'support',
    hitsAir: false,
    roleSummary: '+25% atk speed',
  },
  pyromancer: {
    id: 'pyromancer',
    name: 'Pyromancer',
    cost: HERO_COST.pyromancer,
    damageType: 'magic',
    hitsAir: true,
    roleSummary: 'AoE + burn',
  },
};

export type ModifierDisplayInfo = {
  id: ModifierId;
  name: string;
  effect: string;
};

export const MODIFIER_INFO: Record<ModifierId, ModifierDisplayInfo> = {
  night: {
    id: 'night',
    name: 'Night',
    effect: 'Hero range -20%',
  },
  goldRush: {
    id: 'goldRush',
    name: 'Gold Rush',
    effect: 'Bounty +30%',
  },
  swarm: {
    id: 'swarm',
    name: 'Swarm',
    effect: 'Unit count +40%, HP -30%',
  },
  ironTide: {
    id: 'ironTide',
    name: 'Iron Tide',
    effect: 'All villains +1 armor',
  },
  haste: {
    id: 'haste',
    name: 'Haste',
    effect: 'Villains +20% speed; wave bonus +25 gold',
  },
  blessing: {
    id: 'blessing',
    name: 'Blessing',
    effect: 'Starting gold +40',
  },
};

export type UnitDisplayInfo = {
  id: UnitId;
  name: string;
  shortName: string;
  letter: string;
  bg: PaletteHex;
  fg: PaletteHex;
};

export const UNIT_INFO: Record<UnitId, UnitDisplayInfo> = {
  goblin: {
    id: 'goblin',
    name: 'Goblin',
    shortName: 'Goblin',
    letter: 'G',
    bg: PALETTE.slimeBright,
    fg: PALETTE.void,
  },
  wolfRider: {
    id: 'wolfRider',
    name: 'Wolf Rider',
    shortName: 'Wolf Rider',
    letter: 'W',
    bg: PALETTE.torchGold,
    fg: PALETTE.void,
  },
  imp: {
    id: 'imp',
    name: 'Imp',
    shortName: 'Imp',
    letter: 'I',
    bg: PALETTE.frostBright,
    fg: PALETTE.void,
  },
  skeletonBrute: {
    id: 'skeletonBrute',
    name: 'Skeleton Brute',
    shortName: 'Brute',
    letter: 'S',
    bg: PALETTE.stonePale,
    fg: PALETTE.void,
  },
  orcShieldbearer: {
    id: 'orcShieldbearer',
    name: 'Orc Shieldbearer',
    shortName: 'Orc Shield',
    letter: 'O',
    bg: PALETTE.stoneDark,
    fg: PALETTE.parchmentLight,
  },
  ghost: {
    id: 'ghost',
    name: 'Ghost',
    shortName: 'Ghost',
    letter: 'G',
    bg: PALETTE.magicDark,
    fg: PALETTE.parchmentLight,
  },
  slime: {
    id: 'slime',
    name: 'Slime',
    shortName: 'Slime',
    letter: 'S',
    bg: PALETTE.slimeDark,
    fg: PALETTE.parchmentLight,
  },
  darkPriest: {
    id: 'darkPriest',
    name: 'Dark Priest',
    shortName: 'Priest',
    letter: 'D',
    bg: PALETTE.nightMid,
    fg: PALETTE.parchmentLight,
  },
  necromancer: {
    id: 'necromancer',
    name: 'Necromancer',
    shortName: 'Necromancer',
    letter: 'N',
    bg: PALETTE.bloodDark,
    fg: PALETTE.torchBright,
  },
  ogreWarlord: {
    id: 'ogreWarlord',
    name: 'Ogre Warlord',
    shortName: 'Ogre',
    letter: 'O',
    bg: PALETTE.torchDark,
    fg: PALETTE.parchmentLight,
  },
};

/**
 * Placeholder pixel portrait tile for a raid unit.
 * Centralized in one helper so Dev A's character sprites can replace it cleanly.
 */
export function unitPortrait(unitId: UnitId): HTMLElement {
  const info = UNIT_INFO[unitId];
  const boss = isBoss(unitId);
  return h(
    'span',
    {
      className: boss
        ? 'lc-unit-portrait lc-unit-portrait--boss lc-pixelated'
        : 'lc-unit-portrait lc-pixelated',
      ariaHidden: true,
      style: {
        '--unit-bg': info.bg,
        '--unit-fg': info.fg,
      },
    },
    info.letter,
  );
}
