// Balance simulator CLI.
// node node_modules/vite-node/vite-node.mjs tools/balance/run.ts -- --days 14 [--strategies a,b] [--raids a,b] [--json out.json] [--md out.md]
import { writeFileSync } from 'node:fs';
import { LAUNCH_DAY, buildDailySpec, nextDay } from '../../src/shared/daily/index';
import { replay, type SimConfig } from '../../src/shared/sim/index';
import type { DayKey, RunResult } from '../../src/shared/types';
import { RAIDS } from './raids';
import { formatMarkdown, type RunRecord } from './report';
import { STRATEGIES, playStrategy, type Strategy } from './strategies';

const argValue = (flag: string): string | undefined => {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : undefined;
};

const csv = (flag: string): string[] | undefined => argValue(flag)?.split(',').filter((v) => v.length > 0);

const pick = <T extends { id: string }>(all: readonly T[], names: string[] | undefined, label: string): T[] => {
  if (names === undefined) return [...all];
  return names.map((name) => {
    const found = all.find((item) => item.id === name);
    if (!found) throw new Error(`Unknown ${label} "${name}". Available: ${all.map((i) => i.id).join(', ')}`);
    return found;
  });
};

const days = Number(argValue('--days') ?? 14);
if (!Number.isInteger(days) || days < 1) throw new Error('--days must be a positive integer');

const strategies: Strategy[] = pick(STRATEGIES, csv('--strategies'), 'strategy');
const raids = pick(
  RAIDS.map((r) => ({ ...r, id: r.name })),
  csv('--raids'),
  'raid',
);

const dayKeys: DayKey[] = [];
for (let day = LAUNCH_DAY; dayKeys.length < days; day = nextDay(day)) dayKeys.push(day);

/** Fields a live snapshot exposes; these must match the replayed RunResult. */
const desyncOf = (live: { castleHp: number; gold: number; tick: number; waveIndex: number }, result: RunResult): boolean =>
  live.castleHp !== result.castleHp ||
  live.gold !== result.goldRemaining ||
  live.tick !== result.ticks ||
  live.waveIndex !== result.waveReached;

const records: RunRecord[] = [];
const started = Date.now();

for (const day of dayKeys) {
  for (const raid of raids) {
    const spec = buildDailySpec({ day, raid: raid.raid });
    const config: SimConfig = { ...spec, isTutorial: false };
    for (const strategy of strategies) {
      const live = playStrategy(strategy, config);
      const snap = live.sim.snapshot();
      let result: RunResult;
      let desync = false;
      try {
        result = replay(config, live.log);
        desync = desyncOf(snap, result);
      } catch (error) {
        process.stderr.write(`DESYNC ${day} ${raid.name} ${strategy.id}: replay threw: ${String(error)}\n`);
        desync = true;
        result = {
          outcome: snap.phase === 'victory' ? 'victory' : 'defeat',
          castleHp: snap.castleHp,
          goldRemaining: snap.gold,
          killedRaidCost: 0,
          hpLostWave8: 0,
          waveReached: snap.waveIndex,
          ticks: snap.tick,
          score: 0,
        };
      }
      if (desync) process.stderr.write(`DESYNC ${day} ${raid.name} ${strategy.id}\n`);
      records.push({ day, modifier: spec.modifier, raid: raid.name, strategy: strategy.id, result, desync, capped: live.capped });
    }
  }
}

const seconds = ((Date.now() - started) / 1000).toFixed(1);
const markdown = `${formatMarkdown(records)}\n_Generated in ${seconds}s._\n`;
process.stdout.write(`${markdown}\n`);

const jsonPath = argValue('--json');
if (jsonPath !== undefined) writeFileSync(jsonPath, `${JSON.stringify(records, null, 2)}\n`);
const mdPath = argValue('--md');
if (mdPath !== undefined) writeFileSync(mdPath, markdown);
