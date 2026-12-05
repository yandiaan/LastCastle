// LAST CASTLE — Deterministic WorldBox/ARK-style continent generator (no Math.random).
import type { RegionId, RegionMeta } from './model';

export const WORLD_W = 120;
export const WORLD_H = 130;

export type TerrainKind =
  | 'deepOcean'
  | 'midOcean'
  | 'coastalBlue'
  | 'shallowWater'
  | 'river'
  | 'lake'
  | 'land'
  | 'bridge';

export type LandFeature = 'none' | 'beach' | 'mountain' | 'forest' | 'lava' | 'bog' | 'dune';

export type ContinentCell = {
  terrain: TerrainKind;
  biome: RegionId | null;
  feature: LandFeature;
  transition: boolean;
  coastDist: number;
  elevation: number;
};

export type ContinentData = {
  width: number;
  height: number;
  cells: readonly ContinentCell[];
  /** Ordered `[x, y]` grid points tracing the dotted unlock trail along land & bridges. */
  bridgePath: ReadonlyArray<readonly [number, number]>;
};

export function hash2d(x: number, y: number, seed: number): number {
  let h =
    (Math.imul(x | 0, 374761393) +
      Math.imul(y | 0, 668265263) +
      Math.imul(seed | 0, 1442695041)) |
    0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2d(x: number, y: number, scale: number, seed: number): number {
  const sx = x / scale;
  const sy = y / scale;
  const x0 = Math.floor(sx);
  const y0 = Math.floor(sy);
  const fx = sx - x0;
  const fy = sy - y0;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);

  const a = hash2d(x0, y0, seed);
  const b = hash2d(x0 + 1, y0, seed);
  const c = hash2d(x0, y0 + 1, seed);
  const d = hash2d(x0 + 1, y0 + 1, seed);

  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x: number, y: number, seed: number): number {
  return (
    valueNoise2d(x, y, 20, seed) * 0.52 +
    valueNoise2d(x, y, 10, seed + 17) * 0.28 +
    valueNoise2d(x, y, 5, seed + 53) * 0.14 +
    valueNoise2d(x, y, 2.5, seed + 97) * 0.06
  );
}

function idx(x: number, y: number): number {
  return y * WORLD_W + x;
}

function distToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

function minDistToPolyline(
  px: number,
  py: number,
  pts: ReadonlyArray<readonly [number, number]>,
): number {
  let best = 999;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (!a || !b) continue;
    const d = distToSegment(px, py, a[0], a[1], b[0], b[1]);
    if (d < best) best = d;
  }
  return best;
}

function assignBiome(x: number, y: number): RegionId {
  // Large irregular noise-warped biome patches that bleed naturally into one another.
  const wx = x + (fbm(x, y, 311) - 0.5) * 28;
  const wy = y + (fbm(x, y, 419) - 0.5) * 28;

  // Dithered probabilistic bleed across soft boundaries.
  const jitter = (hash2d(x, y, 503) - 0.5) * 7;

  if (wy + jitter < 36) return 'frostpeak';
  if (wy + jitter > 90) return 'sunscarDunes';
  if (wx + jitter < 40) return 'shadowfen';
  if (wx + jitter > 81) return 'emberforge';
  return 'greenvale';
}

function buildDottedWaypoints(): ReadonlyArray<readonly [number, number]> {
  // Dotted unlock trail following land & bridges across the continent:
  // Greenvale -> Frostpeak -> Emberforge -> Shadowfen -> Sunscar Dunes
  return [
    [58, 69], // Greenvale marker
    [56, 52],
    [57, 36],
    [58, 22], // Frostpeak marker
    [71, 29],
    [84, 41],
    [94, 57], // Emberforge marker
    [82, 71],
    [66, 77],
    [45, 76],
    [26, 62], // Shadowfen marker
    [32, 81],
    [44, 96],
    [66, 105], // Sunscar Dunes marker
  ];
}

export function regionMarkerGridPos(region: RegionMeta): readonly [number, number] {
  const x = Math.max(0, Math.min(WORLD_W - 1, Math.round((region.markerXPct / 100) * WORLD_W)));
  const y = Math.max(0, Math.min(WORLD_H - 1, Math.round((region.markerYPct / 100) * WORLD_H)));
  return [x, y];
}

let cachedContinent: ContinentData | null = null;

export function buildContinentData(): ContinentData {
  if (cachedContinent !== null) return cachedContinent;

  const total = WORLD_W * WORLD_H;
  const elevMap = new Float32Array(total);
  const landMask = new Uint8Array(total);

  // Region anchor points to ensure dry land around markers without creating circles.
  const anchors: ReadonlyArray<readonly [number, number]> = [
    [58, 69], // Greenvale
    [58, 22], // Frostpeak
    [94, 57], // Emberforge
    [26, 62], // Shadowfen
    [66, 105], // Sunscar Dunes
  ];

  // 1. Domain-warped fractal elevation filling most of the 120x130 frame.
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      const wx = x + (fbm(x, y, 101) - 0.5) * 28;
      const wy = y + (fbm(x, y, 203) - 0.5) * 28;

      const nx = Math.abs(x - WORLD_W / 2) / (WORLD_W / 2);
      const ny = Math.abs(y - WORLD_H / 2) / (WORLD_H / 2);
      const boxDist = Math.max(nx * 0.94, ny * 0.94);
      const edgeDrop = Math.max(0, (boxDist - 0.68) * 1.45);

      // Major coastal bays & inlets so coastlines carve dramatically inward.
      const nwBay = Math.exp(-(((x - 16) / 14) ** 2 + ((y - 20) / 15) ** 2)) * 0.34;
      const swGulf = Math.exp(-(((x - 26) / 16) ** 2 + ((y - 104) / 14) ** 2)) * 0.38;
      const seBay = Math.exp(-(((x - 100) / 14) ** 2 + ((y - 96) / 15) ** 2)) * 0.34;
      const nFjord = Math.exp(-(((x - 42) / 6) ** 2 + ((y - 12) / 12) ** 2)) * 0.28;

      // Subtle anchor support blended with noise so markers always sit on solid continent.
      let anchorBoost = 0;
      for (const [ax, ay] of anchors) {
        const d = Math.hypot((x - ax) / 16, (y - ay) / 16);
        anchorBoost = Math.max(anchorBoost, Math.max(0, 1 - d) * 0.22);
      }

      const baseNoise = fbm(wx, wy, 307);
      const detailNoise = valueNoise2d(x, y, 4, 409) * 0.14;
      const elev = baseNoise * 0.78 + detailNoise + anchorBoost - edgeDrop - nwBay - swGulf - seBay - nFjord;

      const i = idx(x, y);
      elevMap[i] = elev;

      const borderClear = x >= 3 && x < WORLD_W - 3 && y >= 3 && y < WORLD_H - 3;
      if (borderClear && elev >= 0.335) {
        landMask[i] = 1;
      } else if (
        borderClear &&
        elev >= 0.23 &&
        elev < 0.305 &&
        valueNoise2d(x, y, 3.2, 509) > 0.63
      ) {
        // Offshore islets and coastal sea rocks.
        landMask[i] = 1;
      }
    }
  }

  // 2. Carve away isolated 1-pixel sea dust while preserving natural 2px+ islets/rocks.
  const terrain = new Array<TerrainKind>(total).fill('deepOcean');
  for (let y = 2; y < WORLD_H - 2; y++) {
    for (let x = 2; x < WORLD_W - 2; x++) {
      const i = idx(x, y);
      if (landMask[i] !== 1) continue;
      let nCount = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          if (landMask[idx(x + dx, y + dy)] === 1) nCount++;
        }
      }
      if (nCount >= 2) {
        terrain[i] = 'land';
      }
    }
  }

  // Ensure main anchor pads stay land.
  for (const [ax, ay] of anchors) {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const px = ax + dx;
        const py = ay + dy;
        if (px > 3 && px < WORLD_W - 3 && py > 3 && py < WORLD_H - 3) {
          terrain[idx(px, py)] = 'land';
        }
      }
    }
  }

  // 3. Mountain ridge spines (dark rock ridges across north, east, and west).
  const ridgeNorth: ReadonlyArray<readonly [number, number]> = [
    [32, 24],
    [48, 17],
    [66, 16],
    [84, 24],
  ];
  const ridgeEast: ReadonlyArray<readonly [number, number]> = [
    [76, 36],
    [86, 51],
    [78, 70],
  ];
  const ridgeWest: ReadonlyArray<readonly [number, number]> = [
    [34, 44],
    [38, 60],
    [34, 76],
  ];

  // 4. Carve branching rivers that widen into estuaries at the sea.
  const riverBranches: ReadonlyArray<{
    pts: ReadonlyArray<readonly [number, number]>;
    startR: number;
    endR: number;
  }> = [
    // River A main stem: Frostpeak mountains -> Lake 1 -> SW Gulf estuary
    {
      pts: [
        [48, 22],
        [44, 35],
        [46, 52],
        [45, 72],
        [39, 88],
        [29, 103],
        [24, 112],
      ],
      startR: 0.7,
      endR: 2.3,
    },
    // River A western tributary: Shadowfen hills -> joins River A above lake
    {
      pts: [
        [22, 46],
        [33, 56],
        [45, 65],
      ],
      startR: 0.6,
      endR: 1.0,
    },
    // River B main stem: Highland Lake 2 -> meanders SE -> SE Bay estuary
    {
      pts: [
        [69, 44],
        [75, 58],
        [81, 74],
        [91, 88],
        [99, 98],
      ],
      startR: 0.7,
      endR: 2.2,
    },
    // River B eastern tributary
    {
      pts: [
        [91, 68],
        [84, 72],
        [80, 74],
      ],
      startR: 0.55,
      endR: 0.9,
    },
  ];

  for (const branch of riverBranches) {
    const pts = branch.pts;
    for (let s = 0; s < pts.length - 1; s++) {
      const a = pts[s];
      const b = pts[s + 1];
      if (!a || !b) continue;
      const segT0 = s / (pts.length - 1);
      const segT1 = (s + 1) / (pts.length - 1);
      const steps = 22;
      for (let k = 0; k <= steps; k++) {
        const lt = k / steps;
        const gt = segT0 + (segT1 - segT0) * lt;
        const wobbleX = (fbm(a[0] + k, a[1], 719) - 0.5) * 2.2;
        const wobbleY = (fbm(a[0], a[1] + k, 727) - 0.5) * 2.2;
        const rx = a[0] + (b[0] - a[0]) * lt + wobbleX;
        const ry = a[1] + (b[1] - a[1]) * lt + wobbleY;
        const radius = branch.startR + (branch.endR - branch.startR) * (gt * gt);
        const rCeil = Math.ceil(radius);
        for (let oy = -rCeil; oy <= rCeil; oy++) {
          for (let ox = -rCeil; ox <= rCeil; ox++) {
            if (ox * ox + oy * oy > radius * radius) continue;
            const tx = Math.round(rx + ox);
            const ty = Math.round(ry + oy);
            if (tx > 1 && tx < WORLD_W - 1 && ty > 1 && ty < WORLD_H - 1) {
              if (terrain[idx(tx, ty)] === 'land') {
                terrain[idx(tx, ty)] = 'river';
              }
            }
          }
        }
      }
    }
  }

  // 5. Carve two organic interior lakes inside solid land beside the river basins.
  const findInteriorCenter = (prefX: number, prefY: number): readonly [number, number] => {
    let best: readonly [number, number] = [prefX, prefY];
    let bestDist = 9999;
    for (let y = Math.max(8, prefY - 12); y <= Math.min(WORLD_H - 9, prefY + 12); y++) {
      for (let x = Math.max(8, prefX - 12); x <= Math.min(WORLD_W - 9, prefX + 12); x++) {
        let dry = true;
        for (let dy = -3; dy <= 3 && dry; dy++) {
          for (let dx = -3; dx <= 3; dx++) {
            const t = terrain[idx(x + dx, y + dy)];
            if (t !== 'land' && t !== 'river') {
              dry = false;
              break;
            }
          }
        }
        if (dry) {
          const d = Math.hypot(x - prefX, y - prefY);
          if (d < bestDist) {
            bestDist = d;
            best = [x, y];
          }
        }
      }
    }
    return best;
  };

  const lakeSpecs: ReadonlyArray<readonly [number, number, number, number]> = [
    [45, 72, 4.6, 3.6], // Central-west lake near River A
    [68, 44, 4.2, 3.2], // North-east highland lake near River B
  ];
  for (const [prefX, prefY, rx, ry] of lakeSpecs) {
    const [lx, ly] = findInteriorCenter(prefX, prefY);
    for (let y = Math.floor(ly - ry - 2); y <= Math.ceil(ly + ry + 2); y++) {
      for (let x = Math.floor(lx - rx - 2); x <= Math.ceil(lx + rx + 2); x++) {
        if (x <= 3 || x >= WORLD_W - 3 || y <= 3 || y >= WORLD_H - 3) continue;
        const dx = (x - lx) / rx;
        const dy = (y - ly) / ry;
        const wob = (fbm(x, y, 613) - 0.5) * 0.4;
        if (dx * dx + dy * dy <= 1 + wob) {
          const curT = terrain[idx(x, y)];
          if (curT === 'land' || curT === 'river') {
            terrain[idx(x, y)] = 'lake';
          }
        }
      }
    }
  }

  // Keep region marker centers on dry land.
  for (const [ax, ay] of anchors) {
    terrain[idx(ax, ay)] = 'land';
  }

  // 6. Place 4-connected bridge tiles wherever the progression trail crosses rivers, lakes, or sea inlets.
  const bridgePath = buildDottedWaypoints();
  for (let i = 0; i < bridgePath.length - 1; i++) {
    const a = bridgePath[i];
    const b = bridgePath[i + 1];
    if (!a || !b) continue;
    const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.ceil(dist * 2));
    let prevX = Math.round(a[0]);
    let prevY = Math.round(a[1]);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const bx = Math.round(a[0] + (b[0] - a[0]) * t);
      const by = Math.round(a[1] + (b[1] - a[1]) * t);
      if (bx !== prevX && by !== prevY) {
        if (terrain[idx(bx, prevY)] !== 'land') {
          terrain[idx(bx, prevY)] = 'bridge';
        }
      }
      if (terrain[idx(bx, by)] !== 'land') {
        terrain[idx(bx, by)] = 'bridge';
      }
      prevX = bx;
      prevY = by;
    }
  }

  // 7. Compute ocean distance from land via multi-source BFS for shallow-to-deep ocean bands.
  const coastDist = new Int16Array(total).fill(99);
  const queue: number[] = [];
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      const i = idx(x, y);
      if (terrain[i] === 'land') {
        coastDist[i] = 0;
        queue.push(i);
      }
    }
  }

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    if (cur === undefined) break;
    const cx = cur % WORLD_W;
    const cy = Math.floor(cur / WORLD_W);
    const d = coastDist[cur] ?? 0;
    if (d >= 12) continue;

    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= WORLD_W || ny < 0 || ny >= WORLD_H) continue;
      const ni = idx(nx, ny);
      if ((coastDist[ni] ?? 99) > d + 1) {
        coastDist[ni] = d + 1;
        queue.push(ni);
      }
    }
  }

  for (let i = 0; i < total; i++) {
    if (terrain[i] === 'deepOcean') {
      const d = coastDist[i] ?? 99;
      if (d <= 2) {
        terrain[i] = 'shallowWater';
      } else if (d <= 5) {
        terrain[i] = 'coastalBlue';
      } else if (d <= 8) {
        terrain[i] = 'midOcean';
      }
    }
  }

  // 8. Assign biomes, transitions, sandy beach rims, mountain ridges, forest canopy, lava, and dunes.
  const biomes = new Array<RegionId | null>(total).fill(null);
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      const i = idx(x, y);
      if (terrain[i] === 'land' || terrain[i] === 'bridge') {
        biomes[i] = assignBiome(x, y);
      }
    }
  }

  const isOcean = (t: TerrainKind | undefined): boolean =>
    t === 'deepOcean' || t === 'midOcean' || t === 'coastalBlue' || t === 'shallowWater';

  const cells: ContinentCell[] = new Array<ContinentCell>(total);
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      const i = idx(x, y);
      const t = terrain[i] ?? 'deepOcean';
      const b = biomes[i] ?? null;
      const elev = elevMap[i] ?? 0;

      let transition = false;
      let feature: LandFeature = 'none';

      if (t === 'land' && b !== null) {
        // Check biome bleed border
        for (let dy = -2; dy <= 2 && !transition; dy += 2) {
          for (let dx = -2; dx <= 2; dx += 2) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || nx >= WORLD_W || ny < 0 || ny >= WORLD_H) continue;
            const nb = biomes[idx(nx, ny)] ?? null;
            if (nb !== null && nb !== b) {
              transition = true;
              break;
            }
          }
        }

        // Sandy beach rim hugging coasts (within 1-2px of ocean)
        let nearOcean = false;
        for (let dy = -1; dy <= 1 && !nearOcean; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || nx >= WORLD_W || ny < 0 || ny >= WORLD_H) {
              nearOcean = true;
              break;
            }
            if (isOcean(terrain[idx(nx, ny)])) {
              nearOcean = true;
              break;
            }
          }
        }

        // Check mountain ridge spines
        const ridgeD = Math.min(
          minDistToPolyline(x, y, ridgeNorth),
          minDistToPolyline(x, y, ridgeEast),
          minDistToPolyline(x, y, ridgeWest),
        );
        const ridgeWob = (fbm(x, y, 809) - 0.5) * 2.2;

        if (nearOcean) {
          feature = 'beach';
        } else if (ridgeD + ridgeWob < 2.2) {
          feature = 'mountain';
        } else if (b === 'emberforge' && Math.hypot(x - 95, y - 41) < 6.5 && hash2d(x, y, 881) < 0.55) {
          feature = 'lava';
        } else if (b === 'shadowfen' && fbm(x, y, 907) > 0.51) {
          feature = 'bog';
        } else if (b === 'sunscarDunes' && fbm(x, y, 919) > 0.505) {
          feature = 'dune';
        } else if ((b === 'greenvale' || b === 'frostpeak') && fbm(x, y, 941) > 0.51) {
          feature = 'forest';
        }
      }

      cells[i] = {
        terrain: t,
        biome: b,
        feature,
        transition,
        coastDist: coastDist[i] ?? 99,
        elevation: elev,
      };
    }
  }

  cachedContinent = {
    width: WORLD_W,
    height: WORLD_H,
    cells,
    bridgePath,
  };
  return cachedContinent;
}

/**
 * Flood-fills from Greenvale's marker across `land` and `bridge` tiles to verify
 * every region marker is reachable.
 */
export function canReachAllRegions(
  data: ContinentData,
  regions: readonly RegionMeta[],
): boolean {
  const greenvale = regions.find((r) => r.id === 'greenvale');
  if (!greenvale) return false;
  const [sx, sy] = regionMarkerGridPos(greenvale);
  const startCell = data.cells[sy * data.width + sx];
  if (!startCell || (startCell.terrain !== 'land' && startCell.terrain !== 'bridge')) {
    return false;
  }

  const visited = new Uint8Array(data.width * data.height);
  const queue: number[] = [sy * data.width + sx];
  visited[sy * data.width + sx] = 1;

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    if (cur === undefined) break;
    const cx = cur % data.width;
    const cy = Math.floor(cur / data.width);

    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= data.width || ny < 0 || ny >= data.height) continue;
      const ni = ny * data.width + nx;
      if (visited[ni] === 1) continue;
      const cell = data.cells[ni];
      if (!cell) continue;
      if (cell.terrain === 'land' || cell.terrain === 'bridge') {
        visited[ni] = 1;
        queue.push(ni);
      }
    }
  }

  return regions.every((region) => {
    const [rx, ry] = regionMarkerGridPos(region);
    return visited[ry * data.width + rx] === 1;
  });
}

export function areMarkersOnLand(
  data: ContinentData,
  regions: readonly RegionMeta[],
): boolean {
  return regions.every((region) => {
    const [rx, ry] = regionMarkerGridPos(region);
    const cell = data.cells[ry * data.width + rx];
    return cell?.terrain === 'land';
  });
}
