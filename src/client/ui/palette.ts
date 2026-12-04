// LAST CASTLE — Shared pixel-art color palette (28 colors, <= 32 max).
// Used by both Dev A's sprites and Dev B's UI kit.
// IMPORTANT: Keep in sync with src/client/ui/tokens.css.

export const PALETTE = {
  // Night blues (backdrop, sky, deep shadow)
  void: '#0b0c14',
  nightDeep: '#141826',
  nightMid: '#1f273d',
  nightLight: '#324163',

  // Stone / castle greys (walls, panels, steel, armor)
  stoneShadow: '#22232c',
  stoneDark: '#353746',
  stoneMid: '#54586c',
  stoneLight: '#9ca2b8',
  stonePale: '#c9cfe0',

  // Parchment (scrolls, bone, primary light text)
  parchmentDark: '#c4b08b',
  parchment: '#e6d8bc',
  parchmentLight: '#f7f0e2',

  // Torch orange / gold (primary CTA, coins, fire, Warlord crown)
  torchDark: '#8c3b14',
  torchOrange: '#d96b1f',
  torchGold: '#f2b632',
  torchBright: '#ffe382',

  // Blood red (danger, hearts, damage, Warlord banner)
  bloodDark: '#6b1622',
  bloodRed: '#b82535',
  bloodBright: '#e84855',

  // Slime green (slime, regen, victory)
  slimeDark: '#1e522d',
  slimeGreen: '#3fa34d',
  slimeBright: '#82d96c',

  // Frost cyan (ice, shield bubble, air)
  frostDark: '#1e5a73',
  frostCyan: '#45b6d6',
  frostBright: '#9be8f5',

  // Magic purple (arcane, necromancer, ghost, fusion)
  magicDark: '#3e2059',
  magicPurple: '#7c42b0',
  magicBright: '#c285f0',
} as const;

export type PaletteKey = keyof typeof PALETTE;
export type PaletteHex = (typeof PALETTE)[PaletteKey];

export const PALETTE_ENTRIES: ReadonlyArray<readonly [PaletteKey, PaletteHex]> = [
  ['void', PALETTE.void],
  ['nightDeep', PALETTE.nightDeep],
  ['nightMid', PALETTE.nightMid],
  ['nightLight', PALETTE.nightLight],
  ['stoneShadow', PALETTE.stoneShadow],
  ['stoneDark', PALETTE.stoneDark],
  ['stoneMid', PALETTE.stoneMid],
  ['stoneLight', PALETTE.stoneLight],
  ['stonePale', PALETTE.stonePale],
  ['parchmentDark', PALETTE.parchmentDark],
  ['parchment', PALETTE.parchment],
  ['parchmentLight', PALETTE.parchmentLight],
  ['torchDark', PALETTE.torchDark],
  ['torchOrange', PALETTE.torchOrange],
  ['torchGold', PALETTE.torchGold],
  ['torchBright', PALETTE.torchBright],
  ['bloodDark', PALETTE.bloodDark],
  ['bloodRed', PALETTE.bloodRed],
  ['bloodBright', PALETTE.bloodBright],
  ['slimeDark', PALETTE.slimeDark],
  ['slimeGreen', PALETTE.slimeGreen],
  ['slimeBright', PALETTE.slimeBright],
  ['frostDark', PALETTE.frostDark],
  ['frostCyan', PALETTE.frostCyan],
  ['frostBright', PALETTE.frostBright],
  ['magicDark', PALETTE.magicDark],
  ['magicPurple', PALETTE.magicPurple],
  ['magicBright', PALETTE.magicBright],
];
