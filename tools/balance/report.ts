// Pure aggregation and markdown formatting for the balance simulator (no I/O).
import { CASTLE_MAX_HP, TICKS_PER_SECOND, type ModifierId, type RunResult } from '../../src/shared/types';

export type RunRecord = {
  day: string;
  modifier: ModifierId;
  raid: string;
  strategy: string;
  result: RunResult;
  /** Live sim and `replay` disagreed on a shared field, or replay threw. */
  desync: boolean;
  /** Hit the tick cap without finishing. */
  capped: boolean;
};

export type Row = {
  strategy: string;
  raid: string;
  runs: number;
  winRate: number;
  avgHpLost: number;
  medianHpLost: number;
  medianTicks: number;
  medianMinutes: number;
  medianScore: number;
  /** waveReached -> count, losses only. */
  lossWaves: Record<number, number>;
  desyncs: number;
};

export type ModifierRow = { modifier: ModifierId; runs: number; winRate: number; avgHpLost: number };

export type Flags = {
  unbeatableRaids: string[];
  trivialRaids: string[];
  lengthOutOfRange: { strategy: string; medianMinutes: number }[];
  desyncs: number;
  capped: number;
};

/** Ranked run length target at 1x (PRD S4), in minutes. */
export const TARGET_MIN_MINUTES = 3;
export const TARGET_MAX_MINUTES = 5;

export const IDLE_STRATEGY = 'idle';

export const median = (values: readonly number[]): number => {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const upper = sorted[mid] ?? 0;
  return sorted.length % 2 === 1 ? upper : ((sorted[mid - 1] ?? 0) + upper) / 2;
};

export const average = (values: readonly number[]): number =>
  values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;

const hpLost = (record: RunRecord): number => CASTLE_MAX_HP - record.result.castleHp;

const isWin = (record: RunRecord): boolean => record.result.outcome === 'victory';

const winRate = (records: readonly RunRecord[]): number =>
  records.length === 0 ? 0 : (100 * records.filter(isWin).length) / records.length;

const ticksToMinutes = (ticks: number): number => ticks / TICKS_PER_SECOND / 60;

const unique = (values: readonly string[]): string[] => [...new Set(values)];

export const aggregate = (records: readonly RunRecord[]): Row[] => {
  const rows: Row[] = [];
  for (const strategy of unique(records.map((r) => r.strategy))) {
    for (const raid of unique(records.map((r) => r.raid))) {
      const group = records.filter((r) => r.strategy === strategy && r.raid === raid);
      if (group.length === 0) continue;
      const lossWaves: Record<number, number> = {};
      for (const record of group) {
        if (!isWin(record)) {
          const wave = record.result.waveReached;
          lossWaves[wave] = (lossWaves[wave] ?? 0) + 1;
        }
      }
      const medianTicks = median(group.map((r) => r.result.ticks));
      rows.push({
        strategy,
        raid,
        runs: group.length,
        winRate: winRate(group),
        avgHpLost: average(group.map(hpLost)),
        medianHpLost: median(group.map(hpLost)),
        medianTicks,
        medianMinutes: ticksToMinutes(medianTicks),
        medianScore: median(group.map((r) => r.result.score)),
        lossWaves,
        desyncs: group.filter((r) => r.desync).length,
      });
    }
  }
  return rows;
};

/** Per-modifier breakdown over non-idle strategies. */
export const aggregateModifiers = (records: readonly RunRecord[]): ModifierRow[] => {
  const active = records.filter((r) => r.strategy !== IDLE_STRATEGY);
  return [...new Set(active.map((r) => r.modifier))].map((modifier) => {
    const group = active.filter((r) => r.modifier === modifier);
    return { modifier, runs: group.length, winRate: winRate(group), avgHpLost: average(group.map(hpLost)) };
  });
};

export const computeFlags = (records: readonly RunRecord[]): Flags => {
  const raids = unique(records.map((r) => r.raid));
  const unbeatableRaids = raids.filter((raid) => {
    const active = records.filter((r) => r.raid === raid && r.strategy !== IDLE_STRATEGY);
    return active.length > 0 && !active.some(isWin);
  });
  const trivialRaids = raids.filter((raid) =>
    records.some((r) => r.raid === raid && r.strategy === IDLE_STRATEGY && isWin(r)),
  );
  const lengthOutOfRange = unique(records.map((r) => r.strategy))
    .filter((strategy) => strategy !== IDLE_STRATEGY)
    .map((strategy) => ({
      strategy,
      medianMinutes: ticksToMinutes(median(records.filter((r) => r.strategy === strategy).map((r) => r.result.ticks))),
    }))
    .filter(({ medianMinutes }) => medianMinutes < TARGET_MIN_MINUTES || medianMinutes > TARGET_MAX_MINUTES);
  return {
    unbeatableRaids,
    trivialRaids,
    lengthOutOfRange,
    desyncs: records.filter((r) => r.desync).length,
    capped: records.filter((r) => r.capped).length,
  };
};

const fixed = (value: number, digits = 1): string => value.toFixed(digits);

const formatLossWaves = (lossWaves: Record<number, number>): string => {
  const entries = Object.entries(lossWaves).sort(([a], [b]) => Number(a) - Number(b));
  return entries.length === 0 ? '-' : entries.map(([wave, count]) => `w${wave}:${count}`).join(' ');
};

const table = (header: readonly string[], body: readonly (readonly string[])[]): string[] => [
  `| ${header.join(' | ')} |`,
  `|${header.map(() => '---').join('|')}|`,
  ...body.map((cells) => `| ${cells.join(' | ')} |`),
];

export const formatMarkdown = (records: readonly RunRecord[], title = 'Balance report'): string => {
  const rows = aggregate(records);
  const flags = computeFlags(records);
  const lines: string[] = [`# ${title}`, ''];

  lines.push(
    `${records.length} runs, ${unique(records.map((r) => r.day)).length} days. ` +
      `Length target ${TARGET_MIN_MINUTES}-${TARGET_MAX_MINUTES} min at 1x (${TICKS_PER_SECOND} ticks/s).`,
    '',
    '## Strategy x raid',
    '',
    ...table(
      ['strategy', 'raid', 'runs', 'win %', 'avg HP lost', 'med HP lost', 'med ticks', 'med min', 'med score', 'loss waves'],
      rows.map((row) => [
        row.strategy,
        row.raid,
        String(row.runs),
        fixed(row.winRate, 0),
        fixed(row.avgHpLost),
        fixed(row.medianHpLost, 1),
        fixed(row.medianTicks, 0),
        fixed(row.medianMinutes, 2),
        fixed(row.medianScore, 0),
        formatLossWaves(row.lossWaves),
      ]),
    ),
    '',
    '## By modifier (non-idle strategies)',
    '',
    ...table(
      ['modifier', 'runs', 'win %', 'avg HP lost'],
      aggregateModifiers(records).map((row) => [row.modifier, String(row.runs), fixed(row.winRate, 0), fixed(row.avgHpLost)]),
    ),
    '',
    '## Flags',
    '',
    `- Unbeatable raids (0% win for every non-idle strategy): ${flags.unbeatableRaids.join(', ') || 'none'}`,
    `- Trivial raids (idle wins): ${flags.trivialRaids.join(', ') || 'none'}`,
    `- Strategies with median length outside ${TARGET_MIN_MINUTES}-${TARGET_MAX_MINUTES} min: ` +
      (flags.lengthOutOfRange.map((f) => `${f.strategy} (${fixed(f.medianMinutes, 2)} min)`).join(', ') || 'none'),
    `- DESYNC (live vs replay mismatch): ${flags.desyncs === 0 ? 'none' : String(flags.desyncs)}`,
    `- Runs that hit the tick cap: ${flags.capped}`,
    '',
  );
  return lines.join('\n');
};
