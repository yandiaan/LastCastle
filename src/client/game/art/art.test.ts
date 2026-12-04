import { describe, expect, it } from 'vitest';
import { BOSS_IDS, FUSION_RECIPES, HERO_IDS, VILLAIN_IDS } from '../../../shared/content';
import { ALL_FUSED_HERO_KEYS, castleFrameKey, flagFrameKey, heroFrameKey, villainFrameKey } from './atlas';
import { FUSED_HERO_ART, HERO_ART } from './heroes';
import { ART_COLORS, resolvePixelColor } from './palette';
import type { ColorSwap, PixelGrid } from './palette';
import { BOSS_ART, VILLAIN_ART } from './villains';
import { CASTLE_ART, FLAG_ART, TILE_ART } from './world';

function expectGrid(grid: PixelGrid, width: number, height: number, swap?: ColorSwap): void {
  expect(grid).toHaveLength(height);
  for (const row of grid) {
    expect(row).toHaveLength(width);
    for (const code of row) {
      if (code === '.' || code === ' ') continue;
      expect(resolvePixelColor(code, swap)).toBeDefined();
    }
  }
}

describe('pixel art roster and world tiles', () => {
  it('uses at most 32 colors from the shared palette', () => {
    const unique = new Set(Object.values(ART_COLORS));
    expect(unique.size).toBeLessThanOrEqual(32);
  });

  it('defines 16x16 2-frame idle art and valid promote swaps for every hero', () => {
    for (const id of HERO_IDS) {
      const spec = HERO_ART[id];
      expect(spec.frames).toHaveLength(2);
      for (const frame of spec.frames) {
        expectGrid(frame, 16, 16);
        expectGrid(frame, 16, 16, spec.promoteSwap);
      }
      expect(heroFrameKey(id, false, 0)).toBe(`hero:${id}:0`);
      expect(heroFrameKey(id, true, 1)).toBe(`hero:${id}:p1`);
    }
  });

  it('defines unique 16x16 2-frame sprites for all 4 fused heroes', () => {
    expect(new Set(ALL_FUSED_HERO_KEYS)).toEqual(new Set(Object.keys(FUSION_RECIPES)));
    for (const id of ALL_FUSED_HERO_KEYS) {
      const frames = FUSED_HERO_ART[id];
      expect(frames).toHaveLength(2);
      for (const frame of frames) {
        expectGrid(frame, 16, 16);
      }
    }
    expect(heroFrameKey('flameArcher', true, 0)).toBe('hero:flameArcher:0');
  });

  it('defines 4-frame walk cycles (16x16 villains, 32x32 bosses) for every villain and boss', () => {
    for (const id of VILLAIN_IDS) {
      const frames = VILLAIN_ART[id];
      expect(frames).toHaveLength(4);
      for (const frame of frames) expectGrid(frame, 16, 16);
      expect(villainFrameKey(id, 3)).toBe(`villain:${id}:3`);
    }
    for (const id of BOSS_IDS) {
      const frames = BOSS_ART[id];
      expect(frames).toHaveLength(4);
      for (const frame of frames) expectGrid(frame, 32, 32);
      expect(villainFrameKey(id, 2)).toBe(`villain:${id}:2`);
    }
  });

  it('defines 16x16 map tiles, 3 castle damage states, and a 2-frame flag loop', () => {
    expectGrid(TILE_ART.grassA, 16, 16);
    expectGrid(TILE_ART.grassB, 16, 16);
    expectGrid(TILE_ART.path, 16, 16);
    expectGrid(TILE_ART.slot, 16, 16);
    expect(CASTLE_ART).toHaveLength(3);
    for (const state of CASTLE_ART) expectGrid(state, 16, 16);
    expect(FLAG_ART).toHaveLength(2);
    for (const flag of FLAG_ART) expectGrid(flag, 4, 3);

    expect(castleFrameKey(20)).toBe('castle:0');
    expect(castleFrameKey(12)).toBe('castle:1');
    expect(castleFrameKey(6)).toBe('castle:2');
    expect(flagFrameKey(0)).toBe('flag:0');
    expect(flagFrameKey(1)).toBe('flag:1');
  });
});
