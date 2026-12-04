// LAST CASTLE — Inline SVG pixel icons (16x16 grid, shape-rendering="crispEdges").
// Meaning comes from silhouette/shape, not colour alone (PRD §4.9).

import { PALETTE } from './palette';

export type IconOptions = {
  size?: number;
  label?: string;
  className?: string;
};

type ColorMap = Readonly<Record<string, string>>;

function escapeAttr(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function renderPixelSvg(
  rows: readonly string[],
  colors: ColorMap,
  opts?: IconOptions,
): string {
  const size = opts?.size ?? 16;
  const gridH = rows.length;
  const gridW = rows[0]?.length ?? 16;
  const rects: string[] = [];

  for (let y = 0; y < gridH; y++) {
    const row = rows[y];
    if (row === undefined) continue;
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (ch === undefined || ch === '.' || ch === ' ') {
        x++;
        continue;
      }
      const fill = colors[ch];
      if (fill === undefined) {
        x++;
        continue;
      }
      let run = 1;
      while (x + run < row.length && row[x + run] === ch) {
        run++;
      }
      rects.push(`<rect x="${x}" y="${y}" width="${run}" height="1" fill="${fill}"/>`);
      x += run;
    }
  }

  const classAttr = opts?.className ? ` class="${escapeAttr(opts.className)}"` : '';
  const a11yAttr = opts?.label
    ? ` role="img" aria-label="${escapeAttr(opts.label)}"`
    : ' aria-hidden="true"';

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" ` +
    `viewBox="0 0 ${gridW} ${gridH}" shape-rendering="crispEdges"${classAttr}${a11yAttr}>` +
    rects.join('') +
    '</svg>'
  );
}

// ---------------------------------------------------------------------------
// 16x16 Pixel Art Definitions
// ---------------------------------------------------------------------------

// Physical damage: diagonal arrow / spearhead strike with fletching
const PHYSICAL_GRID = [
  '................',
  '.........KKKKKK.',
  '........KLLWWWK.',
  '.........KLLWWK.',
  '........KLLWWWK.',
  '.......KLLWKWWK.',
  '......KLLWK.K.K.',
  '.....KLLWK......',
  '....KLLWK.......',
  '...KLLWK........',
  '..KTTWK.........',
  '.KTTTK..........',
  '.KTTTKK.........',
  '..KKTTTK........',
  '....KKK.........',
  '................',
] as const;

const PHYSICAL_COLORS: ColorMap = {
  K: PALETTE.void,
  L: PALETTE.stoneLight,
  W: PALETTE.parchmentLight,
  T: PALETTE.torchOrange,
};

// Magic damage: 4-point arcane star with companion sparkles
const MAGIC_GRID = [
  '................',
  '.......KK.......',
  '......KBBK..K...',
  '......KPPK.KBK..',
  '.....KPBPPK.K...',
  '.....KPBPPK.....',
  '..KKKPPWPPPKKK..',
  '.KBBPPWWWPPBBK..',
  '.KBBPPWWWPPBBK..',
  '..KKKPPWPPPKKK..',
  '.....KPBPPK.....',
  '..K..KPBPPK.....',
  '.KBK..KPPK......',
  '..K...KBBK......',
  '.......KK.......',
  '................',
] as const;

const MAGIC_COLORS: ColorMap = {
  K: PALETTE.void,
  P: PALETTE.magicPurple,
  B: PALETTE.magicBright,
  W: PALETTE.parchmentLight,
};

// Air / flying: feathered pixel wing
const AIR_GRID = [
  '................',
  '..........KKKK..',
  '........KKWWWWK.',
  '......KKCCWWWWK.',
  '.....KCCCCWWWKK.',
  '....KCCWWWWWKK..',
  '...KCCWWWWWKK...',
  '..KCCWWWWKK.....',
  '..KCCWWWWWKK....',
  '.KCCWWWWWWKK....',
  '.KCCWWWWKK......',
  '.KCCWWWWWKK.....',
  '..KCCWWKK.......',
  '...KCKK.........',
  '....KK..........',
  '................',
] as const;

const AIR_COLORS: ColorMap = {
  K: PALETTE.void,
  C: PALETTE.frostCyan,
  W: PALETTE.frostBright,
};

// Ghost: domed spectre with hollow eyes and wavy hem
const GHOST_GRID = [
  '................',
  '.....KKKKKK.....',
  '...KKWWWWWWKK...',
  '..KWWBBBBBBWWK..',
  '..KWBWWWWWWBWK..',
  '.KWBWWWWWWWWBWK.',
  '.KWBWKKWWKKWBWK.',
  '.KWBWKKWWKKWBWK.',
  '.KWBWWWWWWWWBWK.',
  '.KWBWWKKKKWWBWK.',
  '.KWBWWWWWWWWBWK.',
  '.KWBWBBBBBBWBWK.',
  '.KWWBKWWWBKWWWK.',
  '.KWWK.KWWK.KWWK.',
  '..KK...KK...KK..',
  '................',
] as const;

const GHOST_COLORS: ColorMap = {
  K: PALETTE.void,
  B: PALETTE.magicBright,
  W: PALETTE.parchmentLight,
};

// Armor: heavy medieval breastplate with pauldrons
const ARMOR_GRID = [
  '................',
  '..KKKK....KKKK..',
  '.KLLWWKKKKWWLLK.',
  '.KLWLLKKKKLLWLK.',
  '.KLLLLWWWWLLLLK.',
  '..KKLWWLLWWLKK..',
  '...KLWLLLLWLK...',
  '...KLLWWWWLLK...',
  '...KLLWLLWLLK...',
  '...KLLWLLWLLK...',
  '...KDDLWWLDDK...',
  '...KDDDDDDDDK...',
  '....KDDLLDDK....',
  '.....KDDDDK.....',
  '......KKKK......',
  '................',
] as const;

const ARMOR_COLORS: ColorMap = {
  K: PALETTE.void,
  D: PALETTE.stoneMid,
  L: PALETTE.stoneLight,
  W: PALETTE.stonePale,
};

// Gold coin: embossed pixel coin with specular glint
const GOLD_GRID = [
  '................',
  '.....KKKKKK.....',
  '...KKGGGGGGKK...',
  '..KGGYYYYYYGGK..',
  '.KGYGDDDDDDGYGK.',
  '.KGYGDGGGGDGYGK.',
  '.KGYGDGYYGDGYGK.',
  '.KGYGDGYGGDGYGK.',
  '.KGYGDGYGGDGYGK.',
  '.KGYGDGYYGDGYGK.',
  '.KGYGDGGGGDGYGK.',
  '.KGYGDDDDDDGYGK.',
  '..KGGDDDDDDGGK..',
  '...KKGGGGGGKK...',
  '.....KKKKKK.....',
  '................',
] as const;

const GOLD_COLORS: ColorMap = {
  K: PALETTE.void,
  D: PALETTE.torchDark,
  G: PALETTE.torchGold,
  Y: PALETTE.torchBright,
};

// Heart (filled): classic pixel heart with specular highlight
const HEART_GRID = [
  '................',
  '................',
  '..KKKK....KKKK..',
  '.KBBBBK..KBBBBK.',
  'KBBWWBBKKBBBBBBK',
  'KBBWWBBBBBBBBBBK',
  'KBBBBBBBBBBBRRBK',
  'KBBBBBBBBBBBRRBK',
  '.KBBBBBBBBBRRBK.',
  '..KBBBBBBBRRBK..',
  '...KBBBBBRRBK...',
  '....KBBBRRBK....',
  '.....KBRRBK.....',
  '......KRRK......',
  '.......KK.......',
  '................',
] as const;

const HEART_COLORS: ColorMap = {
  K: PALETTE.void,
  R: PALETTE.bloodRed,
  B: PALETTE.bloodBright,
  W: PALETTE.parchmentLight,
};

// Heart (empty): identical silhouette as hollow outline
const HEART_EMPTY_GRID = [
  '................',
  '................',
  '..KKKK....KKKK..',
  '.KLLLLK..KLLLLK.',
  'KLDDDDLKKLDDDDLK',
  'KLDDDDDLLDDDDDLK',
  'KLDDDDDDDDDDDDLK',
  'KLDDDDDDDDDDDDLK',
  '.KLDDDDDDDDDDLK.',
  '..KLDDDDDDDDLK..',
  '...KLDDDDDDLK...',
  '....KLDDDDLK....',
  '.....KLDDLK.....',
  '......KLLK......',
  '.......KK.......',
  '................',
] as const;

const HEART_EMPTY_COLORS: ColorMap = {
  K: PALETTE.void,
  D: PALETTE.stoneShadow,
  L: PALETTE.stoneMid,
};

// Crown (Warlord): 3-spired gold crown with blood-red center gem
const CROWN_GRID = [
  '................',
  '.......KK.......',
  '......KYYK......',
  '.KK....KK....KK.',
  'KYYK..KGGK..KYYK',
  '.KK..KGGYYK..KK.',
  '.KGKKGGRRGGKKGK.',
  '.KGGKGGRRGGKGGK.',
  '.KGGGGGGGGGGGGK.',
  '.KGGYGGGGGGYGGK.',
  '.KGGGGGGGGGGGGK.',
  '.KDDDDDDDDDDDDK.',
  '.KGGGGGGGGGGGGK.',
  '..KKKKKKKKKKKK..',
  '................',
  '................',
] as const;

const CROWN_COLORS: ColorMap = {
  K: PALETTE.void,
  D: PALETTE.torchDark,
  G: PALETTE.torchGold,
  Y: PALETTE.torchBright,
  R: PALETTE.bloodBright,
};

// Skull: pixel skull with eye sockets and 3-tooth jaw
const SKULL_GRID = [
  '................',
  '....KKKKKKKK....',
  '...KPPPPPPPPK...',
  '..KPPWWWWWWPPK..',
  '..KPWWWWWWWWPK..',
  '..KPWWWWWWWWPK..',
  '..KPWKKWWKKWPK..',
  '..KPWKKWWKKWPK..',
  '..KPWWWWWWWWPK..',
  '...KPPWKKWPPK...',
  '...KPPWWWWPPK...',
  '....KPPPPPPK....',
  '....KPWKPWPK....',
  '....KPWKPWPK....',
  '.....KKKKKK.....',
  '................',
] as const;

const SKULL_COLORS: ColorMap = {
  K: PALETTE.void,
  P: PALETTE.parchmentDark,
  W: PALETTE.parchmentLight,
};

// Sword: diagonal broadsword with golden crossguard
const SWORD_GRID = [
  '................',
  '............KKK.',
  '...........KWWK.',
  '..........KWWLK.',
  '.........KWWLK..',
  '........KWWLK...',
  '.......KWWLK....',
  '......KWWLK.....',
  '...KKKWWLK......',
  '..KGGKWLK.......',
  '...KGGGK........',
  '...KDKGGK.......',
  '..KDDK.KK.......',
  '.KGGK...........',
  '.KKK............',
  '................',
] as const;

const SWORD_COLORS: ColorMap = {
  K: PALETTE.void,
  L: PALETTE.stoneLight,
  W: PALETTE.parchmentLight,
  G: PALETTE.torchGold,
  D: PALETTE.torchDark,
};

// Shield: heater shield with steel rim and gold cross
const SHIELD_GRID = [
  '................',
  '..KKKKKKKKKKKK..',
  '.KLLLLLLLLLLLLK.',
  '.KLNNNNGGNNNNLK.',
  '.KLNNNNGGNNNNLK.',
  '.KLNNNNGGNNNNLK.',
  '.KLGGGGGGGGGGKL.',
  '.KLGGGGGGGGGGKL.',
  '.KLNNNNGGNNNNLK.',
  '..KLNNNGGNNNLK..',
  '..KLNNNGGNNNLK..',
  '...KLNNGGNNLK...',
  '....KLNGGNLK....',
  '.....KLGGLK.....',
  '......KKKK......',
  '................',
] as const;

const SHIELD_COLORS: ColorMap = {
  K: PALETTE.void,
  L: PALETTE.stonePale,
  N: PALETTE.nightLight,
  G: PALETTE.torchGold,
};

// Sound On: speaker cone + 2 wave arcs (uses currentColor)
const SOUND_ON_GRID = [
  '................',
  '................',
  '.......CC...C...',
  '......CCC....C..',
  '.....CCCC..C..C.',
  '..CCCCCCC...C..C',
  '..CCCCCCC...C..C',
  '..CCCCCCC...C..C',
  '..CCCCCCC...C..C',
  '..CCCCCCC...C..C',
  '.....CCCC..C..C.',
  '......CCC....C..',
  '.......CC...C...',
  '................',
  '................',
  '................',
] as const;

const CURRENT_COLOR_MAP: ColorMap = {
  C: 'currentColor',
};

// Sound Off: speaker cone + bold X (uses currentColor)
const SOUND_OFF_GRID = [
  '................',
  '................',
  '.......CC.......',
  '......CCC.......',
  '.....CCCC.......',
  '..CCCCCCC.C...C.',
  '..CCCCCCC..C.C..',
  '..CCCCCCC...C...',
  '..CCCCCCC..C.C..',
  '..CCCCCCC.C...C.',
  '.....CCCC.......',
  '......CCC.......',
  '.......CC.......',
  '................',
  '................',
  '................',
] as const;

// Motion Off: concentric motion trails with diagonal slash (uses currentColor)
const MOTION_OFF_GRID = [
  '................',
  '..C.............',
  '...C...CCCC.....',
  '....C.....CC....',
  '.....C.....CC...',
  '..CC..C.....CC..',
  '....C..C....CC..',
  '..CCC...C...CC..',
  '.........C..CC..',
  '..CCC.....C.C...',
  '...........C....',
  '.....CCCC...C...',
  '.............C..',
  '..............C.',
  '................',
  '................',
] as const;

// Trophy: golden chalice with handles and pedestal
const TROPHY_GRID = [
  '................',
  '...KKKKKKKKKK...',
  '..KGGGGGGGGGGK..',
  '.KKGYYGGGGGGGK..',
  'KGGKGYGGGGGGKGGK',
  'KG.KGYGGGGGGK.GK',
  'KGGKGGGGGGGGKGGK',
  '.KKKGGGGGGGGKKK.',
  '...KGGGGGGGGK...',
  '....KKGGGGKK....',
  '......KGGK......',
  '......KGGK......',
  '....KKGDDGKK....',
  '...KDDDDDDDDK...',
  '...KKKKKKKKKK...',
  '................',
] as const;

const TROPHY_COLORS: ColorMap = {
  K: PALETTE.void,
  D: PALETTE.torchDark,
  G: PALETTE.torchGold,
  Y: PALETTE.torchBright,
};

// Share: upward arrow leaving a tray (uses currentColor)
const SHARE_GRID = [
  '................',
  '.......CC.......',
  '......CCCC......',
  '.....CCCCCC.....',
  '....CC.CC.CC....',
  '.......CC.......',
  '.......CC.......',
  '.......CC.......',
  '..CC...CC...CC..',
  '..CC...CC...CC..',
  '..CC........CC..',
  '..CC........CC..',
  '..CCCCCCCCCCCC..',
  '..CCCCCCCCCCCC..',
  '................',
  '................',
] as const;

// ---------------------------------------------------------------------------
// Exported icon functions
// ---------------------------------------------------------------------------

export function physical(opts?: IconOptions): string {
  return renderPixelSvg(PHYSICAL_GRID, PHYSICAL_COLORS, opts);
}

export function magic(opts?: IconOptions): string {
  return renderPixelSvg(MAGIC_GRID, MAGIC_COLORS, opts);
}

export function air(opts?: IconOptions): string {
  return renderPixelSvg(AIR_GRID, AIR_COLORS, opts);
}

export function ghost(opts?: IconOptions): string {
  return renderPixelSvg(GHOST_GRID, GHOST_COLORS, opts);
}

export function armor(opts?: IconOptions): string {
  return renderPixelSvg(ARMOR_GRID, ARMOR_COLORS, opts);
}

export function gold(opts?: IconOptions): string {
  return renderPixelSvg(GOLD_GRID, GOLD_COLORS, opts);
}

export function heart(opts?: IconOptions): string {
  return renderPixelSvg(HEART_GRID, HEART_COLORS, opts);
}

export function heartEmpty(opts?: IconOptions): string {
  return renderPixelSvg(HEART_EMPTY_GRID, HEART_EMPTY_COLORS, opts);
}

export function crown(opts?: IconOptions): string {
  return renderPixelSvg(CROWN_GRID, CROWN_COLORS, opts);
}

export function skull(opts?: IconOptions): string {
  return renderPixelSvg(SKULL_GRID, SKULL_COLORS, opts);
}

export function sword(opts?: IconOptions): string {
  return renderPixelSvg(SWORD_GRID, SWORD_COLORS, opts);
}

export function shield(opts?: IconOptions): string {
  return renderPixelSvg(SHIELD_GRID, SHIELD_COLORS, opts);
}

export function soundOn(opts?: IconOptions): string {
  return renderPixelSvg(SOUND_ON_GRID, CURRENT_COLOR_MAP, opts);
}

export function soundOff(opts?: IconOptions): string {
  return renderPixelSvg(SOUND_OFF_GRID, CURRENT_COLOR_MAP, opts);
}

export function motionOff(opts?: IconOptions): string {
  return renderPixelSvg(MOTION_OFF_GRID, CURRENT_COLOR_MAP, opts);
}

export function trophy(opts?: IconOptions): string {
  return renderPixelSvg(TROPHY_GRID, TROPHY_COLORS, opts);
}

export function share(opts?: IconOptions): string {
  return renderPixelSvg(SHARE_GRID, CURRENT_COLOR_MAP, opts);
}

export const ICONS = {
  physical,
  magic,
  air,
  ghost,
  armor,
  gold,
  heart,
  heartEmpty,
  crown,
  skull,
  sword,
  shield,
  soundOn,
  soundOff,
  motionOff,
  trophy,
  share,
} as const;

export type IconName = keyof typeof ICONS;

export function renderIcon(name: IconName, opts?: IconOptions): string {
  return ICONS[name](opts);
}
