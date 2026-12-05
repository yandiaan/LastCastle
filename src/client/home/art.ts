// LAST CASTLE — Procedural 8-bit pixel art & SVG icons for the Home Hub (World + Region views).
import { PALETTE } from '../ui/palette';
import { WORLD_H, WORLD_W, buildContinentData, hash2d, type ContinentCell } from './continent';
import type { MapNodePosition, RegionId } from './model';

type ColorMap = Readonly<Record<string, string>>;

function renderGridSvg(
  rows: readonly string[],
  colors: ColorMap,
  widthPx: number,
  heightPx: number,
  ariaLabel?: string,
): string {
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

  const a11y = ariaLabel ? ` role="img" aria-label="${ariaLabel}"` : ' aria-hidden="true"';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${widthPx}" height="${heightPx}" ` +
    `viewBox="0 0 ${gridW} ${gridH}" shape-rendering="crispEdges"${a11y}>` +
    rects.join('') +
    '</svg>'
  );
}

// 16x16 Flame (streak >= 1; highlighted >= 2 uses bright gold core)
const FLAME_GRID = [
  '................',
  '.......KK.......',
  '......KYYK......',
  '.....KYYYYK.....',
  '.....KYYWWK.....',
  '....KOOYYWWK....',
  '...KKOOYYWWKK...',
  '..KROOOYYWWWRK..',
  '..KROOYYYYWWRK..',
  '..KRROYYYYORRK..',
  '..KRROOYYOORRK..',
  '...KRROOOORRK...',
  '....KRRRRRRK....',
  '.....KKKKKK.....',
  '................',
  '................',
] as const;

export function flameIcon(highlighted: boolean, size: number = 16): string {
  const colors: ColorMap = highlighted
    ? {
        K: PALETTE.void,
        R: PALETTE.torchOrange,
        O: PALETTE.torchGold,
        Y: PALETTE.torchBright,
        W: PALETTE.parchmentLight,
      }
    : {
        K: PALETTE.void,
        R: PALETTE.torchDark,
        O: PALETTE.torchOrange,
        Y: PALETTE.torchGold,
        W: PALETTE.torchBright,
      };
  return renderGridSvg(FLAME_GRID, colors, size, size);
}

// 16x16 Padlock for locked regions
const PADLOCK_GRID = [
  '................',
  '.....KKKKKK.....',
  '....KSSSSSSK....',
  '...KSSKKKKSSK...',
  '...KSK....KSK...',
  '...KSK....KSK...',
  '..KKKKKKKKKKKK..',
  '..KDDDDDDDDDDK..',
  '..KDGGGGGGGGDK..',
  '..KDGDDKKDDGDK..',
  '..KDGDK..KDGK...',
  '..KDGDKKKKDGK...',
  '..KDGDDKKDDGDK..',
  '..KDDDDDDDDDDK..',
  '..KKKKKKKKKKKK..',
  '................',
] as const;

export function padlockIcon(size: number = 14): string {
  return renderGridSvg(
    PADLOCK_GRID,
    {
      K: PALETTE.void,
      S: PALETTE.parchmentLight,
      D: PALETTE.stoneMid,
      G: PALETTE.stonePale,
    },
    size,
    size,
  );
}

// 16x16 Wiki Book / Tome
const WIKI_GRID = [
  '................',
  '..KKKKKKKKKKKK..',
  '.KBBBBWWWWWWWWK.',
  '.KBPPWWWWPPPPWK.',
  '.KBPWWWWWWPPPWK.',
  '.KBPWWKKKKPPPWK.',
  '.KBPWWWWWWPPPWK.',
  '.KBPWWKKKWWWWWK.',
  '.KBPWWWWWWPPPWK.',
  '.KBPWWKKKKPPPWK.',
  '.KBPWWWWWWPPPWK.',
  '.KBPPWWWWPPPPWK.',
  '.KBBBBDDDDDDDDK.',
  '..KKKKKKKKKKKK..',
  '................',
  '................',
] as const;

export function wikiBookIcon(size: number = 16): string {
  return renderGridSvg(
    WIKI_GRID,
    {
      K: PALETTE.void,
      B: PALETTE.frostCyan,
      W: PALETTE.parchmentLight,
      P: PALETTE.parchmentDark,
      D: PALETTE.stoneMid,
    },
    size,
    size,
  );
}

// 16x16 Forge Anvil
const ANVIL_GRID = [
  '................',
  '................',
  '.KKKKKKKKKKKKKK.',
  'KLLLLLLLLLLLLLLK',
  'KSSMMMMMMMMMMSSK',
  '.KKKSSSSSSSSKKK.',
  '....KSSSSSSK....',
  '....KSDDDDSK....',
  '....KSDDDDSK....',
  '...KSSDDDDSSK...',
  '..KSSDDDDDDSSK..',
  '.KDDDDDDDDDDDDK.',
  '.KKKKKKKKKKKKKK.',
  '................',
  '................',
  '................',
] as const;

export function forgeAnvilIcon(size: number = 16): string {
  return renderGridSvg(
    ANVIL_GRID,
    {
      K: PALETTE.void,
      L: PALETTE.stonePale,
      S: PALETTE.stoneLight,
      M: PALETTE.stoneMid,
      D: PALETTE.stoneDark,
    },
    size,
    size,
  );
}

// 16x16 Settings Gear
const GEAR_GRID = [
  '................',
  '......KKKK......',
  '....KKSSSSKK....',
  '..KKSSWWWWSSKK..',
  '..KSWWKKKKWWSK..',
  '.KSWWK....KWWSK.',
  'KSSWK..KK..KWSSK',
  'KSWWK.KGGK.KWWSK',
  'KSWWK.KGGK.KWWSK',
  'KSSWK..KK..KWSSK',
  '.KSWWK....KWWSK.',
  '..KSWWKKKKWWSK..',
  '..KKSSWWWWSSKK..',
  '....KKSSSSKK....',
  '......KKKK......',
  '................',
] as const;

export function gearIcon(size: number = 16): string {
  return renderGridSvg(
    GEAR_GRID,
    {
      K: PALETTE.void,
      S: PALETTE.stoneMid,
      W: PALETTE.stonePale,
      G: PALETTE.torchGold,
    },
    size,
    size,
  );
}

// 12x12 Checkmark for visited nodes
const CHECK_GRID = [
  '............',
  '.........KK.',
  '........KLLK',
  '.......KLLLK',
  '.KK...KLLLK.',
  'KLLK.KLLLK..',
  'KLLLKLLLK...',
  '.KLLLLLK....',
  '..KLLLK.....',
  '...KKK......',
  '............',
  '............',
] as const;

export function checkMarkIcon(size: number = 10): string {
  return renderGridSvg(
    CHECK_GRID,
    {
      K: PALETTE.void,
      L: PALETTE.slimeBright,
    },
    size,
    size,
  );
}

// 16x16 Castle crest icon for header
const CREST_GRID = [
  '................',
  '.KK...KKKK...KK.',
  '.KSK..KSSK..KSK.',
  '.KSSKKSSSSKKSSK.',
  '.KWWWWWWWWWWWWK.',
  '.KSSWSSWWSSWSSK.',
  '.KSSSSSSSSSSSSK.',
  '.KSSGGSSSSGGSSK.',
  '.KSSSSKKKKSSSSK.',
  '.KSSSKDDDDKSSSK.',
  '.KSSSKDDDDKSSSK.',
  '.KSSSKDDDDKSSSK.',
  '..KKKKKKKKKKKK..',
  '................',
  '................',
  '................',
] as const;

export function castleCrestIcon(size: number = 16): string {
  return renderGridSvg(
    CREST_GRID,
    {
      K: PALETTE.void,
      S: PALETTE.stoneLight,
      W: PALETTE.stonePale,
      G: PALETTE.torchGold,
      D: PALETTE.torchDark,
    },
    size,
    size,
  );
}

// 16x16 Left pixel arrow for Region View Back button
const BACK_ARROW_GRID = [
  '................',
  '.......KK.......',
  '......KYYK......',
  '.....KYYK.......',
  '....KYYKKKKKKK..',
  '...KYYYYYYYYYYK.',
  '..KYYYYYYYYYYYK.',
  '...KYYYYYYYYYYK.',
  '....KYYKKKKKKK..',
  '.....KYYK.......',
  '......KYYK......',
  '.......KK.......',
  '................',
  '................',
  '................',
  '................',
] as const;

export function backArrowIcon(size: number = 14): string {
  return renderGridSvg(
    BACK_ARROW_GRID,
    {
      K: PALETTE.void,
      Y: PALETTE.torchBright,
    },
    size,
    size,
  );
}

// 12x12 Upward map arrow toward next region (Frostpeak)
const NORTH_ARROW_GRID = [
  '............',
  '.....KK.....',
  '....KYYK....',
  '...KYYYYK...',
  '..KYYKKYYK..',
  '..KK.KYYK...',
  '.....KYYK...',
  '.....KYYK...',
  '.....KKKK...',
  '............',
  '.....KYYK...',
  '.....KKKK...',
] as const;

export function northArrowIcon(size: number = 12): string {
  return renderGridSvg(
    NORTH_ARROW_GRID,
    {
      K: PALETTE.void,
      Y: PALETTE.frostBright,
    },
    size,
    size,
  );
}

// 24x12 Soft pixel cloud for World View sea drift
const CLOUD_GRID = [
  '........................',
  '........pppppp..........',
  '......ppWWWWWWpp........',
  '....ppWWWWWWWWWWpp......',
  '..ppWWWWWWWWWWWWWWpp....',
  '.pWWWWWWppppppppWWWWp...',
  '..pppppppppppppppppp....',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
] as const;

export function cloudSvg(width: number = 56): string {
  return renderGridSvg(
    CLOUD_GRID,
    {
      W: PALETTE.parchmentLight,
      p: PALETTE.stonePale,
    },
    width,
    Math.round(width / 2),
  );
}

// ---------------------------------------------------------------------------
// Deterministic procedural pixel-art canvases (World View + Region View)
// ---------------------------------------------------------------------------

function randPct(x: number, y: number, seed: number): number {
  return Math.floor(hash2d(x, y, seed) * 100);
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, w: number = 1, h: number = 1): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function drawDottedLine(
  ctx: CanvasRenderingContext2D,
  points: ReadonlyArray<readonly [number, number]>,
  dotColor: string,
  outlineColor: string,
  spacing: number = 4,
): void {
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (!a || !b) continue;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.floor(dist / spacing));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const x = Math.round(a[0] + dx * t);
      const y = Math.round(a[1] + dy * t);
      px(ctx, x - 1, y - 1, outlineColor, 3, 3);
      px(ctx, x, y, dotColor, 1, 1);
    }
  }
}

function drawPineTree(ctx: CanvasRenderingContext2D, cx: number, cy: number, variant: 'green' | 'frost' | 'shadow'): void {
  if (variant === 'green') {
    px(ctx, cx, cy, PALETTE.void);
    px(ctx, cx - 1, cy + 1, PALETTE.void, 3, 1);
    px(ctx, cx, cy + 1, PALETTE.slimeBright);
    px(ctx, cx - 2, cy + 2, PALETTE.void, 5, 1);
    px(ctx, cx - 1, cy + 2, PALETTE.slimeGreen, 3, 1);
    px(ctx, cx - 2, cy + 3, PALETTE.void, 5, 1);
    px(ctx, cx - 1, cy + 3, PALETTE.slimeDark, 3, 1);
    px(ctx, cx, cy + 4, PALETTE.torchDark, 1, 1);
    return;
  }
  if (variant === 'frost') {
    px(ctx, cx, cy, PALETTE.void);
    px(ctx, cx - 1, cy + 1, PALETTE.frostBright, 3, 1);
    px(ctx, cx - 2, cy + 2, PALETTE.frostCyan, 5, 1);
    px(ctx, cx - 2, cy + 3, PALETTE.nightLight, 5, 1);
    px(ctx, cx, cy + 4, PALETTE.stoneDark, 1, 1);
    return;
  }
  px(ctx, cx, cy + 1, PALETTE.void, 1, 4);
  px(ctx, cx - 1, cy + 2, PALETTE.stoneShadow, 1, 1);
  px(ctx, cx + 1, cy + 1, PALETTE.stoneShadow, 1, 1);
  px(ctx, cx - 1, cy + 1, PALETTE.magicPurple, 1, 1);
}

function drawCastleLandmark(ctx: CanvasRenderingContext2D, ox: number, oy: number): void {
  px(ctx, ox, oy, PALETTE.void, 13, 11);
  px(ctx, ox + 1, oy + 1, PALETTE.stoneLight, 2, 2);
  px(ctx, ox + 5, oy + 1, PALETTE.stoneLight, 3, 2);
  px(ctx, ox + 10, oy + 1, PALETTE.stoneLight, 2, 2);
  px(ctx, ox + 1, oy + 3, PALETTE.stonePale, 11, 7);
  px(ctx, ox + 3, oy + 4, PALETTE.stoneMid, 7, 1);
  px(ctx, ox + 5, oy + 6, PALETTE.torchDark, 3, 4);
  px(ctx, ox + 2, oy + 5, PALETTE.bloodRed, 2, 2);
  px(ctx, ox + 9, oy + 5, PALETTE.bloodRed, 2, 2);
  // Gold banner flag
  px(ctx, ox + 6, oy - 4, PALETTE.void, 1, 4);
  px(ctx, ox + 7, oy - 4, PALETTE.torchGold, 4, 2);
  px(ctx, ox + 7, oy - 3, PALETTE.torchBright, 2, 1);
}

function drawMountainLandmark(ctx: CanvasRenderingContext2D, cx: number, topY: number): void {
  for (let r = 0; r < 9; r++) {
    const w = r * 2 + 1;
    px(ctx, cx - r - 1, topY + r, PALETTE.void, w + 2, 1);
    px(ctx, cx - r, topY + r, r < 4 ? PALETTE.parchmentLight : PALETTE.stoneMid, w, 1);
  }
}

function drawVolcanoLandmark(ctx: CanvasRenderingContext2D, cx: number, topY: number): void {
  for (let r = 0; r < 9; r++) {
    const w = 4 + r * 2;
    const sx = cx - Math.floor(w / 2);
    px(ctx, sx - 1, topY + r, PALETTE.void, w + 2, 1);
    px(ctx, sx, topY + r, PALETTE.stoneDark, w, 1);
  }
  // Crater & lava stream
  px(ctx, cx - 2, topY, PALETTE.torchGold, 4, 2);
  px(ctx, cx - 1, topY + 2, PALETTE.torchOrange, 2, 4);
  px(ctx, cx, topY + 5, PALETTE.bloodRed, 2, 4);
}

function drawSpireLandmark(ctx: CanvasRenderingContext2D, cx: number, topY: number): void {
  px(ctx, cx - 2, topY + 4, PALETTE.void, 5, 10);
  px(ctx, cx - 1, topY + 1, PALETTE.void, 3, 3);
  px(ctx, cx, topY, PALETTE.magicBright, 1, 2);
  px(ctx, cx - 1, topY + 5, PALETTE.stoneDark, 3, 8);
  px(ctx, cx, topY + 6, PALETTE.magicBright, 1, 2);
}

function drawPyramidLandmark(ctx: CanvasRenderingContext2D, cx: number, topY: number): void {
  for (let r = 0; r < 8; r++) {
    const w = r * 2 + 1;
    px(ctx, cx - r - 1, topY + r, PALETTE.void, w + 2, 1);
    px(ctx, cx - r, topY + r, PALETTE.torchGold, w, 1);
    px(ctx, cx, topY + r, PALETTE.torchDark, r + 1, 1);
  }
}

function drawDuneRidge(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  px(ctx, x, y, PALETTE.parchment, 5, 1);
  px(ctx, x + 1, y + 1, PALETTE.torchDark, 4, 1);
}

function drawCropField(ctx: CanvasRenderingContext2D, ox: number, oy: number): void {
  px(ctx, ox, oy, PALETTE.torchDark, 6, 4);
  px(ctx, ox, oy + 1, PALETTE.parchmentDark, 6, 1);
  px(ctx, ox, oy + 3, PALETTE.parchmentDark, 6, 1);
}

function landColorFor(cell: ContinentCell, x: number, y: number): string {
  const n = randPct(x, y, 17);
  const dither = (x + y) % 2 === 0;
  const biome: RegionId | null = cell.biome;

  // Sandy / rocky coastal beach rim (WorldBox/ARK style, no black cartoon outline)
  if (cell.feature === 'beach') {
    if (biome === 'frostpeak') return n < 55 ? PALETTE.stonePale : PALETTE.stoneLight;
    if (biome === 'emberforge') return n < 50 ? PALETTE.stoneDark : PALETTE.torchDark;
    if (biome === 'shadowfen') return n < 50 ? PALETTE.parchmentDark : PALETTE.stoneMid;
    return n < 62 ? PALETTE.parchment : PALETTE.parchmentDark;
  }

  // Dark-rock mountain ridges running across the continent
  if (cell.feature === 'mountain') {
    if (biome === 'frostpeak') {
      return n < 45 ? PALETTE.parchmentLight : n < 78 ? PALETTE.stoneLight : PALETTE.stoneDark;
    }
    if (biome === 'emberforge') {
      return n < 55 ? PALETTE.stoneShadow : n < 85 ? PALETTE.stoneDark : PALETTE.bloodDark;
    }
    return n < 42 ? PALETTE.stoneShadow : n < 78 ? PALETTE.stoneDark : PALETTE.stoneMid;
  }

  if (biome === 'frostpeak') {
    if (cell.transition && dither) return PALETTE.slimeDark;
    if (cell.feature === 'forest') return n < 60 ? PALETTE.slimeDark : PALETTE.frostDark;
    return n < 18 ? PALETTE.stoneLight : n < 52 ? PALETTE.frostBright : PALETTE.parchmentLight;
  }

  if (biome === 'emberforge') {
    if (cell.feature === 'lava') {
      return n < 30 ? PALETTE.torchBright : n < 70 ? PALETTE.torchGold : PALETTE.torchOrange;
    }
    if (cell.transition && dither) return PALETTE.slimeDark;
    return n < 42 ? PALETTE.stoneShadow : n < 74 ? PALETTE.stoneDark : n < 90 ? PALETTE.bloodDark : PALETTE.torchDark;
  }

  if (biome === 'shadowfen') {
    if (cell.feature === 'bog') {
      return n < 40 ? PALETTE.magicPurple : n < 78 ? PALETTE.magicDark : PALETTE.magicBright;
    }
    if (cell.transition && dither) return PALETTE.slimeDark;
    return n < 48 ? PALETTE.magicDark : n < 78 ? PALETTE.nightMid : PALETTE.slimeDark;
  }

  if (biome === 'sunscarDunes') {
    if (cell.transition && dither) return PALETTE.slimeGreen;
    if (cell.feature === 'dune') {
      return n < 55 ? PALETTE.parchment : PALETTE.torchGold;
    }
    return n < 40 ? PALETTE.parchmentDark : n < 82 ? PALETTE.parchment : PALETTE.torchDark;
  }

  // Greenvale: rich multi-shade meadows + dark forest canopy clusters
  if (cell.transition) {
    if (y < 42 && dither) return PALETTE.frostDark;
    if (y > 84 && dither) return PALETTE.parchmentDark;
    if (x < 44 && dither) return PALETTE.magicDark;
    if (x > 76 && dither) return PALETTE.torchDark;
  }
  if (cell.feature === 'forest') {
    return n < 68 ? PALETTE.slimeDark : PALETTE.slimeGreen;
  }
  return n < 15 ? PALETTE.slimeDark : n < 84 ? PALETTE.slimeGreen : PALETTE.slimeBright;
}

let cachedWorldCanvas: HTMLCanvasElement | null = null;

function renderContinentToCanvas(canvas: HTMLCanvasElement): void {
  const data = buildContinentData();
  canvas.width = WORLD_W;
  canvas.height = WORLD_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, WORLD_W, WORLD_H);

  const cellAt = (x: number, y: number) => {
    if (x < 0 || x >= WORLD_W || y < 0 || y >= WORLD_H) return undefined;
    return data.cells[y * WORLD_W + x];
  };

  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      const cell = cellAt(x, y);
      if (!cell) continue;

      if (cell.terrain === 'deepOcean') {
        px(ctx, x, y, randPct(x, y, 4) < 5 ? PALETTE.nightMid : PALETTE.nightDeep);
      } else if (cell.terrain === 'midOcean') {
        px(ctx, x, y, PALETTE.nightMid);
      } else if (cell.terrain === 'coastalBlue') {
        px(ctx, x, y, PALETTE.nightLight);
      } else if (cell.terrain === 'shallowWater') {
        // Clean pale turquoise shallows hugging every coast & islet
        if (cell.coastDist === 1) {
          px(ctx, x, y, randPct(x, y, 7) < 40 ? PALETTE.frostBright : PALETTE.frostCyan);
        } else {
          px(ctx, x, y, PALETTE.frostDark);
        }
      } else if (cell.terrain === 'river' || cell.terrain === 'lake') {
        const edgeFoam = randPct(x, y, 9) < 42;
        px(ctx, x, y, edgeFoam ? PALETTE.frostCyan : PALETTE.frostDark);
      } else if (cell.terrain === 'bridge') {
        px(ctx, x, y, PALETTE.torchDark);
      } else {
        px(ctx, x, y, landColorFor(cell, x, y));
      }
    }
  }

  // Greenvale roads leading to the Castle & crop fields
  drawDottedLine(
    ctx,
    [
      [44, 59],
      [56, 58],
      [68, 59],
    ],
    PALETTE.parchmentDark,
    PALETTE.torchDark,
    2,
  );
  drawCropField(ctx, 47, 63);
  drawCropField(ctx, 64, 62);

  // Dotted progression trail following land & bridges
  drawDottedLine(ctx, data.bridgePath, PALETTE.torchGold, PALETTE.void, 5);

  // Biome landmarks & terrain details
  // Greenvale castle keep (centre)
  drawCastleLandmark(ctx, 51, 46);
  drawPineTree(ctx, 43, 52, 'green');
  drawPineTree(ctx, 69, 53, 'green');
  drawPineTree(ctx, 49, 73, 'green');

  // Frostpeak snowy mountains & pines (north)
  drawMountainLandmark(ctx, 45, 13);
  drawMountainLandmark(ctx, 68, 12);
  drawPineTree(ctx, 35, 22, 'frost');
  drawPineTree(ctx, 79, 20, 'frost');

  // Emberforge volcano & lava rivers (east)
  drawVolcanoLandmark(ctx, 94, 34);
  px(ctx, 95, 44, PALETTE.torchOrange, 2, 5);
  px(ctx, 97, 48, PALETTE.bloodRed, 3, 2);

  // Shadowfen spire & dead trees (west)
  drawSpireLandmark(ctx, 22, 41);
  drawPineTree(ctx, 14, 51, 'shadow');
  drawPineTree(ctx, 29, 71, 'shadow');

  // Sunscar Dunes pyramid, sand ridges & oasis palm (south)
  drawPyramidLandmark(ctx, 77, 98);
  drawDuneRidge(ctx, 50, 107);
  drawDuneRidge(ctx, 64, 96);
  drawPineTree(ctx, 69, 108, 'green');
}

/**
 * Renders the cached 120x130 WorldBox/ARK-style continent once and blits onto `canvas`.
 */
export function paintContinentCanvas(canvas: HTMLCanvasElement): void {
  if (cachedWorldCanvas === null && typeof document !== 'undefined') {
    const offscreen = document.createElement('canvas');
    renderContinentToCanvas(offscreen);
    cachedWorldCanvas = offscreen;
  }

  canvas.width = WORLD_W;
  canvas.height = WORLD_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, WORLD_W, WORLD_H);

  if (cachedWorldCanvas !== null) {
    ctx.drawImage(cachedWorldCanvas, 0, 0);
  } else {
    renderContinentToCanvas(canvas);
  }
}

/**
 * Paints the close-up Greenvale biome map (112 x 92 pixel grid) for the 20-node snake.
 */
export function paintRegionBiomeCanvas(
  canvas: HTMLCanvasElement,
  positions: readonly MapNodePosition[],
): void {
  const gw = 112;
  const gh = 92;
  canvas.width = gw;
  canvas.height = gh;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, gw, gh);

  px(ctx, 0, 0, PALETTE.nightDeep, gw, gh);

  const isLand = (x: number, y: number): boolean => {
    const wob = Math.sin(x * 0.22) * 1.5 + Math.cos(y * 0.25) * 1.5;
    return x >= 4 + wob && x <= gw - 5 - wob && y >= 5 + wob * 0.5 && y <= gh - 6 - wob * 0.5;
  };

  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      if (isLand(x, y)) {
        const edge = !isLand(x - 1, y) || !isLand(x + 1, y) || !isLand(x, y - 1) || !isLand(x, y + 1);
        const cliff = !isLand(x, y + 2);
        if (edge) {
          px(ctx, x, y, PALETTE.void);
        } else if (cliff) {
          px(ctx, x, y, PALETTE.torchDark);
        } else {
          const n = randPct(x, y, 31);
          px(ctx, x, y, n < 12 ? PALETTE.slimeDark : n < 90 ? PALETTE.slimeGreen : PALETTE.slimeBright);
        }
      } else if (isLand(x - 1, y) || isLand(x + 1, y) || isLand(x, y - 1) || isLand(x, y + 1)) {
        px(ctx, x, y, PALETTE.frostCyan);
      }
    }
  }

  // Dirt trail connecting Day 1..20 snake positions
  const toX = (pct: number): number => Math.round((pct / 100) * gw);
  const toY = (pct: number): number => Math.round((pct / 100) * gh);

  for (let i = 0; i < positions.length - 1; i++) {
    const a = positions[i];
    const b = positions[i + 1];
    if (!a || !b) continue;
    const ax = toX(a.xPct);
    const ay = toY(a.yPct);
    const bx = toX(b.xPct);
    const by = toY(b.yPct);
    const steps = 14;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const rx = Math.round(ax + (bx - ax) * t);
      const ry = Math.round(ay + (by - ay) * t);
      px(ctx, rx - 1, ry - 1, PALETTE.torchDark, 4, 4);
      px(ctx, rx, ry, PALETTE.parchmentDark, 2, 2);
    }
  }

  // Dotted bridge leading north from Day 20 toward Frostpeak
  const node20 = positions[positions.length - 1];
  if (node20) {
    const nx = toX(node20.xPct);
    const ny = toY(node20.yPct);
    drawDottedLine(ctx, [[nx, ny - 4], [nx, 2]], PALETTE.frostBright, PALETTE.void, 4);
  }

  // Decorative pines in margins
  drawPineTree(ctx, 7, 8, 'green');
  drawPineTree(ctx, 103, 9, 'green');
  drawPineTree(ctx, 6, 46, 'green');
  drawPineTree(ctx, 104, 48, 'green');
  drawPineTree(ctx, 8, 82, 'green');
  drawPineTree(ctx, 102, 82, 'green');
}
