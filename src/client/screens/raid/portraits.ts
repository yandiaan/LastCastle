// Unit & trait display metadata + swappable pixel-square placeholder portraits.

import { isBoss } from '../../../shared/content';
import type { TraitId, UnitId } from '../../../shared/types';
import { h } from '../../ui/dom';
import type { IconName } from '../../ui/icons';
import { PALETTE } from '../../ui/palette';

export type UnitDisplayMeta = {
  readonly name: string;
  readonly shortName: string;
  readonly initial: string;
  readonly bg: string;
  readonly fg: string;
  readonly keyIcons: readonly IconName[];
};

export const UNIT_META: Readonly<Record<UnitId, UnitDisplayMeta>> = {
  goblin: {
    name: 'Goblin',
    shortName: 'Goblin',
    initial: 'G',
    bg: PALETTE.slimeDark,
    fg: PALETTE.slimeBright,
    keyIcons: [],
  },
  wolfRider: {
    name: 'Wolf Rider',
    shortName: 'Wolf',
    initial: 'W',
    bg: PALETTE.torchDark,
    fg: PALETTE.torchBright,
    keyIcons: [],
  },
  imp: {
    name: 'Imp',
    shortName: 'Imp',
    initial: 'I',
    bg: PALETTE.frostDark,
    fg: PALETTE.frostBright,
    keyIcons: ['air'],
  },
  skeletonBrute: {
    name: 'Skeleton Brute',
    shortName: 'Brute',
    initial: 'B',
    bg: PALETTE.stoneMid,
    fg: PALETTE.parchmentLight,
    keyIcons: ['armor'],
  },
  orcShieldbearer: {
    name: 'Orc Shieldbearer',
    shortName: 'Orc',
    initial: 'O',
    bg: PALETTE.stoneDark,
    fg: PALETTE.stonePale,
    keyIcons: ['armor'],
  },
  ghost: {
    name: 'Ghost',
    shortName: 'Ghost',
    initial: 'GH',
    bg: PALETTE.magicDark,
    fg: PALETTE.magicBright,
    keyIcons: ['ghost'],
  },
  slime: {
    name: 'Slime',
    shortName: 'Slime',
    initial: 'SL',
    bg: PALETTE.slimeGreen,
    fg: PALETTE.void,
    keyIcons: [],
  },
  darkPriest: {
    name: 'Dark Priest',
    shortName: 'Priest',
    initial: 'DP',
    bg: PALETTE.magicPurple,
    fg: PALETTE.parchmentLight,
    keyIcons: ['magic'],
  },
  necromancer: {
    name: 'Necromancer',
    shortName: 'Necro',
    initial: 'N',
    bg: PALETTE.bloodDark,
    fg: PALETTE.torchBright,
    keyIcons: ['crown'],
  },
  ogreWarlord: {
    name: 'Ogre Warlord',
    shortName: 'Ogre',
    initial: 'OW',
    bg: PALETTE.bloodRed,
    fg: PALETTE.torchBright,
    keyIcons: ['crown', 'armor'],
  },
};

export type TraitDisplayMeta = {
  readonly name: string;
  readonly short: string;
  readonly icon: IconName;
};

export const TRAIT_META: Readonly<Record<TraitId, TraitDisplayMeta>> = {
  swift: {
    name: 'Swift',
    short: 'SW',
    icon: 'air',
  },
  armored: {
    name: 'Armored',
    short: 'AR',
    icon: 'armor',
  },
  shielded: {
    name: 'Shielded',
    short: 'SH',
    icon: 'shield',
  },
  regenerating: {
    name: 'Regen',
    short: 'RG',
    icon: 'heart',
  },
};

export const ICON_LABELS: Readonly<Partial<Record<IconName, string>>> = {
  air: 'Flying',
  ghost: 'Physical immune',
  armor: 'Armored',
  crown: 'Boss',
  magic: 'Magic',
  shield: 'Shielded',
  heart: 'Regenerating',
};

/**
 * Placeholder unit portrait: coloured pixel square + initial.
 * Single function so real sprites can replace it in one place later.
 */
export function unitPortrait(unitId: UnitId, size: 'sm' | 'md' = 'md'): HTMLElement {
  const meta = UNIT_META[unitId];
  const boss = isBoss(unitId);
  const classes = [
    'lc-raid-portrait',
    `lc-raid-portrait--${size}`,
    boss ? 'lc-raid-portrait--boss' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return h(
    'span',
    {
      className: classes,
      ariaHidden: true,
      style: {
        background: meta.bg,
        color: meta.fg,
      },
    },
    meta.initial,
  );
}
