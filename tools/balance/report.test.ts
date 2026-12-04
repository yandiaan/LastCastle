import { describe, expect, it } from 'vitest';
import { aggregate, aggregateModifiers, average, computeFlags, formatMarkdown, median, type RunRecord } from './report';

const record = (over: Partial<RunRecord> & { outcome?: 'victory' | 'defeat'; castleHp?: number; ticks?: number }): RunRecord => ({
  day: '2026-12-04',
  modifier: 'night',
  raid: 'default',
  strategy: 'balanced',
  desync: false,
  capped: false,
  ...over,
  result: {
    outcome: over.outcome ?? 'victory',
    castleHp: over.castleHp ?? 20,
    goldRemaining: 0,
    killedRaidCost: 0,
    hpLostWave8: 0,
    waveReached: over.outcome === 'defeat' ? 5 : 8,
    ticks: over.ticks ?? 7200,
    score: 1000,
  },
});

describe('balance report', () => {
  it('computes median and average', () => {
    expect(median([])).toBe(0);
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 10])).toBe(2.5);
    expect(average([1, 2, 3])).toBe(2);
  });

  it('aggregates win rate, hp lost, minutes and loss waves per strategy x raid', () => {
    const rows = aggregate([
      record({ castleHp: 20 }),
      record({ outcome: 'defeat', castleHp: 0, ticks: 3600 }),
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ runs: 2, winRate: 50, avgHpLost: 10, medianTicks: 5400, medianMinutes: 3, lossWaves: { 5: 1 } });
  });

  it('breaks down by modifier excluding idle', () => {
    const rows = aggregateModifiers([record({}), record({ strategy: 'idle', modifier: 'haste' })]);
    expect(rows.map((r) => r.modifier)).toEqual(['night']);
  });

  it('flags unbeatable, trivial and out-of-range length', () => {
    const flags = computeFlags([
      record({ raid: 'wall', outcome: 'defeat', ticks: 1000 }),
      record({ raid: 'wall', strategy: 'idle', outcome: 'defeat', ticks: 1000 }),
      record({ raid: 'easy', strategy: 'idle', ticks: 7200 }),
      record({ raid: 'easy', ticks: 7200 }),
      record({ raid: 'easy', strategy: 'fast', ticks: 3000 }),
      record({ raid: 'easy', desync: true }),
    ]);
    expect(flags.unbeatableRaids).toEqual(['wall']);
    expect(flags.trivialRaids).toEqual(['easy']);
    expect(flags.lengthOutOfRange).toHaveLength(1);
    expect(flags.desyncs).toBe(1);
  });

  it('formats markdown with all sections', () => {
    const md = formatMarkdown([record({})]);
    expect(md).toContain('## Strategy x raid');
    expect(md).toContain('| balanced | default | 1 | 100 |');
    expect(md).toContain('## Flags');
  });
});
