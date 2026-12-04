import { PALETTE } from '../../ui/palette';

export type PixelGrid = readonly string[];
export type ColorSwap = Readonly<Record<string, string>>;

/** Maps single-character pixel codes to the shared 28-color UI/sprite palette. */
export const ART_COLORS: Readonly<Record<string, string>> = {
  k: PALETTE.void,
  n: PALETTE.nightDeep,
  N: PALETTE.nightMid,
  l: PALETTE.nightLight,
  d: PALETTE.stoneShadow,
  s: PALETTE.stoneDark,
  m: PALETTE.stoneMid,
  S: PALETTE.stoneLight,
  w: PALETTE.stonePale,
  p: PALETTE.parchmentDark,
  P: PALETTE.parchment,
  W: PALETTE.parchmentLight,
  t: PALETTE.torchDark,
  o: PALETTE.torchOrange,
  g: PALETTE.torchGold,
  y: PALETTE.torchBright,
  r: PALETTE.bloodDark,
  R: PALETTE.bloodRed,
  e: PALETTE.bloodBright,
  v: PALETTE.slimeDark,
  G: PALETTE.slimeGreen,
  L: PALETTE.slimeBright,
  c: PALETTE.frostDark,
  C: PALETTE.frostCyan,
  B: PALETTE.frostBright,
  u: PALETTE.magicDark,
  M: PALETTE.magicPurple,
  V: PALETTE.magicBright,
};

export function resolvePixelColor(code: string, swap?: ColorSwap): string | undefined {
  if (code === '.' || code === ' ') return undefined;
  const mapped = swap?.[code] ?? code;
  return ART_COLORS[mapped];
}
