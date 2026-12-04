import { describe, expect, it } from 'vitest';
import { FIXTURE_DAILY_SPEC } from '../../shared/content/fixtures';
import { createSim } from '../../shared/sim';
import type { SimEvent, SimSnapshot } from '../../shared/sim';
import { SiegeVfx } from './vfx';

function emptySnapshot(overrides: Partial<SimSnapshot> = {}): SimSnapshot {
  return {
    tick: 1,
    phase: 'wave',
    waveIndex: 1,
    buildTicksLeft: 0,
    gold: 100,
    castleHp: 20,
    waitingForFirstBuild: false,
    heroes: Array.from({ length: 8 }, () => null),
    villains: [],
    projectiles: [],
    events: [],
    ...overrides,
  };
}

describe('SiegeVfx', () => {
  it('triggers hit flash, squash, and death puff when reduced motion is off', () => {
    const vfx = new SiegeVfx();
    const hit: SimEvent = { type: 'hit', id: 1, damage: 8, x: 4500, y: 5000 };
    vfx.update(16, [hit], emptySnapshot(), false);

    expect(vfx.isVillainFlashing(1)).toBe(true);
    expect(vfx.getVillainSquash(1, 0, 8)).toEqual({ w: 10, h: 6, hopY: 0 });
    expect(vfx.particles.some((p) => p.active)).toBe(true);

    const death: SimEvent = { type: 'death', id: 1, unit: 'goblin', x: 4500, y: 5000 };
    vfx.update(16, [death], emptySnapshot(), false);

    expect(vfx.isVillainFlashing(1)).toBe(false);
    const activePuffs = vfx.particles.filter((p) => p.active);
    expect(activePuffs.length).toBeGreaterThanOrEqual(6);
    expect(activePuffs.some((p) => p.vx !== 0 || p.vy !== 0)).toBe(true);
  });

  it('triggers castle shake and flash on leak, and suppresses them under reduced motion', () => {
    const vfx = new SiegeVfx();
    const leak: SimEvent = { type: 'leak', id: 2, damage: 2, x: 4500, y: 15000 };
    vfx.update(16, [leak], emptySnapshot({ castleHp: 18 }), false);

    expect(vfx.isCastleFlashing()).toBe(true);
    const shake = vfx.getShakeOffset();
    expect(shake.x !== 0 || shake.y !== 0).toBe(true);

    // Enabling reduced motion immediately clears active shake and flash.
    vfx.update(16, [], emptySnapshot({ castleHp: 18 }), true);
    expect(vfx.isCastleFlashing()).toBe(false);
    expect(vfx.getShakeOffset()).toEqual({ x: 0, y: 0 });

    // New leak under reduced motion never shakes or flashes.
    vfx.update(16, [leak], emptySnapshot({ castleHp: 16 }), true);
    expect(vfx.isCastleFlashing()).toBe(false);
    expect(vfx.getShakeOffset()).toEqual({ x: 0, y: 0 });
  });

  it('suppresses villain hit flashes and flying particles when reduced motion is on', () => {
    const vfx = new SiegeVfx();
    const hit: SimEvent = { type: 'hit', id: 5, damage: 10, x: 4500, y: 5000 };
    const death: SimEvent = { type: 'death', id: 5, unit: 'imp', x: 4500, y: 5000 };

    vfx.update(16, [hit], emptySnapshot(), true);
    expect(vfx.isVillainFlashing(5)).toBe(false);
    expect(vfx.getVillainSquash(5, 450, 8)).toEqual({ w: 8, h: 8, hopY: 0 });

    vfx.update(16, [death], emptySnapshot(), true);
    const active = vfx.particles.filter((p) => p.active);
    expect(active).toEqual([expect.objectContaining({ vx: 0, vy: 0 })]);
  });

  it('reacts to real sim events without mutating sim state', () => {
    const sim = createSim({ ...FIXTURE_DAILY_SPEC, isTutorial: false });
    expect(sim.apply({ type: 'build', slot: 0, hero: 'ranger' }).ok).toBe(true);
    const snap = sim.snapshot();
    const before = structuredClone(snap);
    const vfx = new SiegeVfx();
    vfx.update(16, snap.events, snap, false);

    expect(vfx.getHeroSquash(0).w).toBeGreaterThan(8);
    expect(snap).toEqual(before);
  });

  it('triggers a view-only fuse burst and respects reduced motion', () => {
    const fuse: SimEvent = { type: 'fuse', slot: 0, with: 1, hero: 'flameArcher' };
    const normal = new SiegeVfx();
    normal.update(16, [fuse], emptySnapshot(), false);
    expect(normal.getHeroSquash(0).w).toBeGreaterThan(8);
    expect(normal.particles.filter((p) => p.active).length).toBeGreaterThanOrEqual(9);

    const reduced = new SiegeVfx();
    reduced.update(16, [fuse], emptySnapshot(), true);
    expect(reduced.getHeroSquash(0)).toEqual({ w: 8, h: 9, offsetY: 0 });
    expect(reduced.particles.some((p) => p.active)).toBe(false);
  });
});
