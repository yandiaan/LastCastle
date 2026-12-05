import { describe, expect, it } from 'vitest';
import type { SimEvent, SimSnapshot } from '../../shared/sim';
import { CASTLE_MAX_HP } from '../../shared/types';
import { createFeedbackTracker } from './feedback';

function snapshot(tick: number, overrides: Partial<SimSnapshot> = {}): SimSnapshot {
  return {
    tick,
    phase: 'wave',
    waveIndex: 1,
    buildTicksLeft: 0,
    gold: 100,
    castleHp: CASTLE_MAX_HP,
    waitingForFirstBuild: false,
    heroes: Array.from({ length: 8 }, () => null),
    villains: [],
    projectiles: [],
    events: [],
    ...overrides,
  };
}

function death(id: number, x: number, y: number): SimEvent {
  return { type: 'death', id, unit: 'goblin', x, y };
}

describe('createFeedbackTracker', () => {
  it('tracks leaks from each wave start and returns independent stats snapshots', () => {
    const tracker = createFeedbackTracker();
    tracker.update(snapshot(1), [
      { type: 'waveStart', waveIndex: 1 },
      { type: 'leak', id: 1, damage: 2, x: 4500, y: 15000 },
    ]);
    expect(tracker.update(snapshot(2, { waveIndex: 2, castleHp: 18 }), [
      { type: 'waveEnd', waveIndex: 1 },
      { type: 'waveStart', waveIndex: 2 },
      { type: 'waveEnd', waveIndex: 2 },
    ])).toEqual([
      { type: 'waveClear', waveIndex: 1, perfect: false },
      { type: 'waveClear', waveIndex: 2, perfect: true },
    ]);
    const stats = tracker.stats();
    expect(stats).toEqual({ kills: 0, leaks: 1, perfectWaves: 1, bestMultiKill: 0, clutches: 0 });
    stats.leaks = 99;
    expect(tracker.stats().leaks).toBe(1);
  });

  it('groups deaths through the inclusive window and expires from the first death tick', () => {
    const tracker = createFeedbackTracker();
    expect(tracker.update(snapshot(10), [death(1, 1001, 1000)])).toEqual([]);
    expect(tracker.update(snapshot(20), [death(2, 2000, 3000)])).toEqual([]);
    expect(tracker.update(snapshot(25), [
      { type: 'summon', id: 3, unit: 'goblin', summonerId: 4, x: 4000, y: 6002 },
      death(3, 4000, 6002),
    ])).toEqual([]);
    expect(tracker.stats().bestMultiKill).toBe(3);
    expect(tracker.update(snapshot(26), [death(4, 5000, 6000)])).toEqual([
      { type: 'multiKill', count: 3, x: 2333, y: 3334 },
    ]);
    expect(tracker.update(snapshot(42), [])).toEqual([]);
    expect(tracker.stats().kills).toBe(4);
  });

  it('records a group below the configured minimum without emitting it', () => {
    const tracker = createFeedbackTracker({ multiKillWindowTicks: 2, minMultiKill: 4 });
    expect(tracker.update(snapshot(1), [death(1, 0, 0), death(2, 0, 0), death(3, 0, 0)])).toEqual([]);
    expect(tracker.update(snapshot(4), [])).toEqual([]);
    expect(tracker.stats().bestMultiKill).toBe(3);
  });

  it('emits danger only at threshold transitions', () => {
    const tracker = createFeedbackTracker();
    expect(tracker.update(snapshot(1), [])).toEqual([]);
    expect(tracker.update(snapshot(2, { castleHp: 6 }), [])).toEqual([{ type: 'danger', level: 'low' }]);
    expect(tracker.update(snapshot(3, { castleHp: 4 }), [])).toEqual([]);
    expect(tracker.update(snapshot(4, { castleHp: 3 }), [])).toEqual([{ type: 'danger', level: 'critical' }]);
    expect(tracker.update(snapshot(5, { castleHp: 1 }), [])).toEqual([]);
    expect(tracker.update(snapshot(6, { castleHp: 4 }), [])).toEqual([{ type: 'danger', level: 'low' }]);
    expect(tracker.update(snapshot(7, { castleHp: 7 }), [])).toEqual([{ type: 'danger', level: 'none' }]);
  });

  it.each([0, 3])('requires positive HP at or below the configured critical threshold (%i HP)', (castleHp) => {
    const tracker = createFeedbackTracker({ lowHp: 4, criticalHp: 2 });
    expect(tracker.update(snapshot(1, { castleHp }), [{ type: 'waveEnd', waveIndex: 1 }])).toEqual([
      { type: 'waveClear', waveIndex: 1, perfect: true },
      { type: 'danger', level: castleHp === 0 ? 'critical' : 'low' },
    ]);
    expect(tracker.stats().clutches).toBe(0);
  });

  it('orders wave clears, clutches, multi-kills and danger across a single batch', () => {
    const tracker = createFeedbackTracker({ minMultiKill: 2 });
    expect(tracker.update(snapshot(10, { castleHp: 3 }), [
      death(1, 0, 0),
      death(2, 2, 2),
      { type: 'waveEnd', waveIndex: 1 },
      { type: 'waveStart', waveIndex: 2 },
      death(3, 4, 4),
      death(4, 6, 6),
      { type: 'waveEnd', waveIndex: 2 },
    ])).toEqual([
      { type: 'waveClear', waveIndex: 1, perfect: true },
      { type: 'waveClear', waveIndex: 2, perfect: true },
      { type: 'clutch', waveIndex: 1, castleHp: 3 },
      { type: 'clutch', waveIndex: 2, castleHp: 3 },
      { type: 'multiKill', count: 2, x: 1, y: 1 },
      { type: 'multiKill', count: 2, x: 5, y: 5 },
      { type: 'danger', level: 'critical' },
    ]);
    expect(tracker.stats()).toEqual({ kills: 4, leaks: 0, perfectWaves: 2, bestMultiKill: 2, clutches: 2 });
  });

  it.each(['victory', 'defeat'] satisfies SimSnapshot['phase'][])(
    'flushes the pending group on %s without repeating it',
    (phase) => {
      const tracker = createFeedbackTracker({ minMultiKill: 2 });
      tracker.update(snapshot(1), [death(1, 1000, 2000)]);
      const terminal = snapshot(2, { phase });
      expect(tracker.update(terminal, [death(2, 3000, 4000)])).toEqual([
        { type: 'multiKill', count: 2, x: 2000, y: 3000 },
      ]);
      expect(tracker.update(terminal, [])).toEqual([]);
    },
  );
});
