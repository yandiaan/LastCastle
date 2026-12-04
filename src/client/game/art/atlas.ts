import type { Scene } from 'phaser';
import { isBoss } from '../../../shared/content';
import { BUILD_SLOTS, MAP_HEIGHT, MAP_WIDTH, PATH_WAYPOINTS, TILE_SIZE_PX } from '../../../shared/content/map';
import { isFusedHeroId } from '../../../shared/sim/fusion';
import type { BossId, FusedHeroId, HeroId, UnitId, VillainId } from '../../../shared/types';
import { FUSED_HERO_ART, HERO_ART } from './heroes';
import { resolvePixelColor } from './palette';
import type { ColorSwap, PixelGrid } from './palette';
import { BOSS_ART, VILLAIN_ART } from './villains';
import { CASTLE_ART, FLAG_ART, TILE_ART } from './world';

export const ATLAS_TEXTURE_KEY = 'siege-atlas';
export const MAP_TEXTURE_KEY = 'siege-map';

type AtlasEntry = Readonly<{
  key: string;
  grid: PixelGrid;
  w: number;
  h: number;
  swap?: ColorSwap;
}>;

export function heroFrameKey(hero: HeroId | FusedHeroId, promoted: boolean, frame: 0 | 1): string {
  if (isFusedHeroId(hero)) return `hero:${hero}:${frame}`;
  return promoted ? `hero:${hero}:p${frame}` : `hero:${hero}:${frame}`;
}

export function villainFrameKey(unit: UnitId, frame: 0 | 1 | 2 | 3): string {
  return `villain:${unit}:${frame}`;
}

export function castleFrameKey(hp: number): string {
  const state = hp > 12 ? 0 : hp > 6 ? 1 : 2;
  return `castle:${state}`;
}

export function flagFrameKey(frame: 0 | 1): string {
  return `flag:${frame}`;
}

export function drawPixelGrid(
  ctx: CanvasRenderingContext2D,
  grid: PixelGrid,
  ox: number,
  oy: number,
  swap?: ColorSwap,
): void {
  for (let y = 0; y < grid.length; y++) {
    const row = grid[y];
    if (!row) continue;
    for (let x = 0; x < row.length; x++) {
      const code = row[x];
      if (!code) continue;
      const color = resolvePixelColor(code, swap);
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(ox + x, oy + y, 1, 1);
    }
  }
}

function collectAtlasEntries(): readonly AtlasEntry[] {
  const small: AtlasEntry[] = [];
  const large: AtlasEntry[] = [];

  for (const [id, spec] of Object.entries(HERO_ART)) {
    spec.frames.forEach((grid, f) => {
      small.push({ key: `hero:${id}:${f}`, grid, w: 16, h: 16 });
      small.push({ key: `hero:${id}:p${f}`, grid, w: 16, h: 16, swap: spec.promoteSwap });
    });
  }
  for (const [id, frames] of Object.entries(FUSED_HERO_ART)) {
    frames.forEach((grid, f) => {
      small.push({ key: `hero:${id}:${f}`, grid, w: 16, h: 16 });
    });
  }
  for (const [id, frames] of Object.entries(VILLAIN_ART)) {
    frames.forEach((grid, f) => {
      small.push({ key: `villain:${id}:${f}`, grid, w: 16, h: 16 });
    });
  }
  for (const [id, frames] of Object.entries(BOSS_ART)) {
    frames.forEach((grid, f) => {
      large.push({ key: `villain:${id}:${f}`, grid, w: 32, h: 32 });
    });
  }
  CASTLE_ART.forEach((grid, state) => {
    small.push({ key: `castle:${state}`, grid, w: 16, h: 16 });
  });
  FLAG_ART.forEach((grid, frame) => {
    small.push({ key: `flag:${frame}`, grid, w: 4, h: 3 });
  });

  return [...small, ...large];
}

function buildMapTexture(scene: Scene): void {
  if (scene.textures.exists(MAP_TEXTURE_KEY)) return;
  const tex = scene.textures.createCanvas(
    MAP_TEXTURE_KEY,
    MAP_WIDTH * TILE_SIZE_PX,
    MAP_HEIGHT * TILE_SIZE_PX,
  );
  if (!tex) return;
  const ctx = tex.getContext();

  for (let y = 0; y < MAP_HEIGHT; y++) {
    for (let x = 0; x < MAP_WIDTH; x++) {
      const tile = (x + y) % 2 === 0 ? TILE_ART.grassA : TILE_ART.grassB;
      drawPixelGrid(ctx, tile, x * TILE_SIZE_PX, y * TILE_SIZE_PX);
    }
  }
  for (let index = 1; index < PATH_WAYPOINTS.length; index++) {
    const from = PATH_WAYPOINTS[index - 1];
    const to = PATH_WAYPOINTS[index];
    if (!from || !to) continue;
    const minX = Math.min(from.x, to.x);
    const maxX = Math.max(from.x, to.x);
    const minY = Math.min(from.y, to.y);
    const maxY = Math.max(from.y, to.y);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        drawPixelGrid(ctx, TILE_ART.path, x * TILE_SIZE_PX, y * TILE_SIZE_PX);
      }
    }
  }
  for (const { x, y } of BUILD_SLOTS) {
    drawPixelGrid(ctx, TILE_ART.slot, x * TILE_SIZE_PX, y * TILE_SIZE_PX);
  }
  tex.refresh();
}

export function buildSiegeTextures(scene: Scene): void {
  buildMapTexture(scene);
  if (scene.textures.exists(ATLAS_TEXTURE_KEY)) return;

  const entries = collectAtlasEntries();
  const atlasWidth = 256;
  const smallEntries = entries.filter((entry) => entry.w <= 16);
  const largeEntries = entries.filter((entry) => entry.w > 16);
  const smallRows = Math.ceil(smallEntries.length / 16);
  const largeRows = Math.ceil(largeEntries.length / 8);
  const atlasHeight = Math.max(16, smallRows * 16 + largeRows * 32);

  const tex = scene.textures.createCanvas(ATLAS_TEXTURE_KEY, atlasWidth, atlasHeight);
  if (!tex) return;
  const ctx = tex.getContext();

  smallEntries.forEach((entry, index) => {
    const x = (index % 16) * 16;
    const y = Math.floor(index / 16) * 16;
    drawPixelGrid(ctx, entry.grid, x, y, entry.swap);
    tex.add(entry.key, 0, x, y, entry.w, entry.h);
  });

  const largeOffsetY = smallRows * 16;
  largeEntries.forEach((entry, index) => {
    const x = (index % 8) * 32;
    const y = largeOffsetY + Math.floor(index / 8) * 32;
    drawPixelGrid(ctx, entry.grid, x, y, entry.swap);
    tex.add(entry.key, 0, x, y, entry.w, entry.h);
  });

  tex.refresh();
}

export function isBossSprite(unit: UnitId): unit is BossId {
  return isBoss(unit);
}

export const ALL_VILLAIN_KEYS: readonly VillainId[] = [
  'goblin', 'wolfRider', 'imp', 'skeletonBrute', 'orcShieldbearer', 'ghost', 'slime', 'darkPriest',
];

export const ALL_BOSS_KEYS: readonly BossId[] = ['necromancer', 'ogreWarlord'];
export const ALL_HERO_KEYS: readonly HeroId[] = ['ranger', 'knight', 'rogue', 'frostMage', 'pyromancer', 'cleric'];
export const ALL_FUSED_HERO_KEYS: readonly FusedHeroId[] = ['flameArcher', 'paladin', 'stormSage', 'shadowHunter'];
