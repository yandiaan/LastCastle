import type { SimEvent, SimSnapshot } from '../../shared/sim';

export type DangerLevel = 'none' | 'low' | 'critical';

export type FeedbackSignal =
  | { type: 'waveClear'; waveIndex: number; perfect: boolean }
  | { type: 'multiKill'; count: number; x: number; y: number }
  | { type: 'danger'; level: DangerLevel }
  | { type: 'clutch'; waveIndex: number; castleHp: number };

export type FeedbackStats = {
  kills: number;
  leaks: number;
  perfectWaves: number;
  bestMultiKill: number;
  clutches: number;
};

export type FeedbackOptions = {
  multiKillWindowTicks?: number;
  minMultiKill?: number;
  lowHp?: number;
  criticalHp?: number;
};

export type FeedbackTracker = {
  update(snapshot: SimSnapshot, events: readonly SimEvent[]): FeedbackSignal[];
  stats(): FeedbackStats;
};

export const createFeedbackTracker: (options?: FeedbackOptions) => FeedbackTracker = ({
  multiKillWindowTicks = 15,
  minMultiKill = 3,
  lowHp = 6,
  criticalHp = 3,
} = {}) => {
  const totals: FeedbackStats = { kills: 0, leaks: 0, perfectWaves: 0, bestMultiKill: 0, clutches: 0 };
  let waveLeaked = false;
  let danger: DangerLevel = 'none';
  let group: { firstTick: number; count: number; sumX: number; sumY: number } | undefined;

  function closeGroup(signals: FeedbackSignal[]): void {
    if (!group) return;
    const { count, sumX, sumY } = group;
    if (count >= minMultiKill) {
      signals.push({ type: 'multiKill', count, x: Math.trunc(sumX / count), y: Math.trunc(sumY / count) });
    }
    group = undefined;
  }

  return {
    update(snapshot, events) {
      const { castleHp, phase, tick } = snapshot;
      const level: DangerLevel = castleHp <= criticalHp ? 'critical' : castleHp <= lowHp ? 'low' : 'none';
      const signals: FeedbackSignal[] = [];
      const clutches: FeedbackSignal[] = [];
      const multiKills: FeedbackSignal[] = [];

      if (group && tick - group.firstTick > multiKillWindowTicks) closeGroup(multiKills);

      for (const event of events) {
        switch (event.type) {
          case 'waveStart':
            waveLeaked = false;
            break;
          case 'leak':
            totals.leaks += 1;
            waveLeaked = true;
            break;
          case 'death':
            totals.kills += 1;
            group ??= { firstTick: tick, count: 0, sumX: 0, sumY: 0 };
            group.count += 1;
            group.sumX += event.x;
            group.sumY += event.y;
            totals.bestMultiKill = Math.max(totals.bestMultiKill, group.count);
            break;
          case 'waveEnd':
            signals.push({ type: 'waveClear', waveIndex: event.waveIndex, perfect: !waveLeaked });
            if (!waveLeaked) totals.perfectWaves += 1;
            if (level === 'critical' && castleHp > 0) {
              clutches.push({ type: 'clutch', waveIndex: event.waveIndex, castleHp });
              totals.clutches += 1;
            }
            closeGroup(multiKills);
            break;
        }
      }

      if (phase === 'victory' || phase === 'defeat') closeGroup(multiKills);
      signals.push(...clutches, ...multiKills);
      if (level !== danger) {
        signals.push({ type: 'danger', level });
        danger = level;
      }
      return signals;
    },
    stats: () => ({ ...totals }),
  };
};
