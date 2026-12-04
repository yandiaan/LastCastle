import { describe, expect, it } from 'vitest';
import { RAID_BUDGET, RAID_MAX_BOSSES, RAID_MAX_UNITS, SLOT_COUNT, WAVE_COUNT } from '../types';
import { FIXTURE_DAILY_SPEC } from './fixtures';
import {
  BOSS_IDS,
  MUST_BOSSES,
  MUST_HEROES,
  MUST_TRAITS,
  MUST_VILLAINS,
  TRAIT_RAID_COST,
  UNIT_RAID_COST,
  isBoss,
  raidCost,
} from './index';
import { BUILD_SLOTS, MAP_HEIGHT, MAP_WIDTH, PATH_WAYPOINTS, SLOT_ADJACENCY } from './map';

describe('siege content', () => {
  it('keeps the raid costs from PRD 2.4 and adds trait costs', () => {
    expect(UNIT_RAID_COST).toEqual({
      goblin: 1, wolfRider: 2, imp: 2, skeletonBrute: 4, orcShieldbearer: 4,
      ghost: 3, slime: 3, darkPriest: 4, necromancer: 12, ogreWarlord: 12,
    });
    expect(TRAIT_RAID_COST).toEqual({ swift: 1, armored: 1, shielded: 2, regenerating: 1 });
    expect(raidCost({ unit: 'ghost', traits: ['swift', 'shielded'] })).toBe(6);
    for (const boss of BOSS_IDS) {
      expect(raidCost({ unit: boss, traits: [] })).toBe(12);
    }
  });

  it('fits an orthogonal top-to-bottom path and eight adjacent build slots in 9 by 16 tiles', () => {
    expect([MAP_WIDTH, MAP_HEIGHT]).toEqual([9, 16]);
    const pathTiles = new Set<string>();
    const tileKey = (x: number, y: number) => `${x},${y}`;
    for (const [index, tile] of PATH_WAYPOINTS.entries()) {
      expect(Number.isInteger(tile.x) && Number.isInteger(tile.y)).toBe(true);
      expect(tile.x).toBeGreaterThanOrEqual(0);
      expect(tile.x).toBeLessThan(MAP_WIDTH);
      expect(tile.y).toBeGreaterThanOrEqual(0);
      expect(tile.y).toBeLessThan(MAP_HEIGHT);
      const next = PATH_WAYPOINTS[index + 1];
      if (!next) {
        pathTiles.add(tileKey(tile.x, tile.y));
        continue;
      }
      expect((tile.x === next.x) !== (tile.y === next.y)).toBe(true);
      const dx = Math.sign(next.x - tile.x);
      const dy = Math.sign(next.y - tile.y);
      for (let x = tile.x, y = tile.y; x !== next.x || y !== next.y; x += dx, y += dy) {
        expect(pathTiles.has(tileKey(x, y))).toBe(false);
        pathTiles.add(tileKey(x, y));
      }
    }
    expect(PATH_WAYPOINTS[0]?.y).toBe(0);
    expect(PATH_WAYPOINTS.at(-1)?.y).toBe(MAP_HEIGHT - 1);
    expect(BUILD_SLOTS).toHaveLength(SLOT_COUNT);
    expect(new Set(BUILD_SLOTS.map(({ x, y }) => tileKey(x, y))).size).toBe(SLOT_COUNT);
    expect(SLOT_ADJACENCY).toHaveLength(SLOT_COUNT);
    for (const [index, { x, y }] of BUILD_SLOTS.entries()) {
      expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(MAP_WIDTH);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThan(MAP_HEIGHT);
      expect(pathTiles.has(tileKey(x, y))).toBe(false);
      expect([tileKey(x - 1, y), tileKey(x + 1, y), tileKey(x, y - 1), tileKey(x, y + 1)]
        .some((neighbor) => pathTiles.has(neighbor))).toBe(true);
      const neighbors = BUILD_SLOTS.flatMap((slot, other) =>
        Math.abs(slot.x - x) + Math.abs(slot.y - y) === 1 ? [other] : [],
      );
      expect(SLOT_ADJACENCY[index]).toEqual(neighbors);
      for (const neighbor of neighbors) expect(SLOT_ADJACENCY[neighbor]).toContain(index);
    }
  });

  it('provides all eight fixture waves at the planned budgets using Must-tier content', () => {
    const { heroes, waves, raid } = FIXTURE_DAILY_SPEC;
    expect(heroes).toEqual(MUST_HEROES);
    expect(waves).toHaveLength(WAVE_COUNT);
    expect(waves.at(-1)).toEqual(raid);
    expect(waves.map((wave) => wave.units.reduce((total, spawn) => total + raidCost(spawn), 0)))
      .toEqual([6, 9, 12, 16 + UNIT_RAID_COST.necromancer, 18, 22, 26, 30]);
    expect(waves[3]?.units.filter((spawn) => isBoss(spawn.unit)))
      .toEqual([{ unit: 'necromancer', traits: [] }]);
    for (const { units } of waves) {
      for (const { unit, traits } of units) {
        if (isBoss(unit)) {
          expect(MUST_BOSSES).toContain(unit);
          expect(traits).toEqual([]);
        } else {
          expect(MUST_VILLAINS).toContain(unit);
        }
        for (const trait of traits) expect(MUST_TRAITS).toContain(trait);
      }
    }
    expect(raid.units.reduce((total, spawn) => total + raidCost(spawn), 0)).toBeLessThanOrEqual(RAID_BUDGET);
    expect(raid.units.length).toBeLessThanOrEqual(RAID_MAX_UNITS);
    expect(raid.units.filter(({ unit }) => isBoss(unit)).length).toBeLessThanOrEqual(RAID_MAX_BOSSES);
  });
});
