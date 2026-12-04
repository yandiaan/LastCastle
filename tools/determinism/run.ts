// Determinism harness (B-05): replays randomized InputLogs in-process and across client/server bundles.
// Run: node node_modules/vite-node/vite-node.mjs tools/determinism/run.ts [--count N] [--seed S]
import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';
import { createSim, replay as replaySource, type SimConfig } from '../../src/shared/sim/index';
import type { InputLog, RunResult } from '../../src/shared/types';
import { generateLogs, type GeneratedLog } from './logs';

type ReplayFn = (config: SimConfig, log: InputLog) => RunResult;
type SimModule = { replay: ReplayFn; createSim: typeof createSim };
type Outcome = { result: RunResult } | { error: string };

const arg = (name: string, fallback: number): number => {
  const at = process.argv.indexOf(`--${name}`);
  const value = at >= 0 ? Number(process.argv[at + 1]) : fallback;
  if (!Number.isInteger(value) || value < 0) throw new Error(`--${name} must be a non-negative integer`);
  return value;
};

const COUNT = arg('count', 1000);
const SEED = arg('seed', 1);
const ROOT = resolve(import.meta.dirname, '../..');
const CACHE = resolve(ROOT, 'node_modules/.cache/determinism');

const attempt = (fn: ReplayFn, config: SimConfig, log: InputLog): Outcome => {
  try {
    return { result: fn(config, log) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
};

const bundle = async (name: string, ssr: boolean): Promise<SimModule> => {
  const outDir = resolve(CACHE, name);
  await build({
    root: ROOT,
    configFile: false,
    publicDir: false,
    logLevel: 'error',
    build: {
      outDir,
      emptyOutDir: true,
      minify: true,
      target: ssr ? 'node22' : 'es2020',
      ssr,
      sourcemap: false,
      lib: { entry: resolve(ROOT, 'src/shared/sim/index.ts'), formats: ['es'] },
      rollupOptions: { output: { entryFileNames: 'sim.mjs' } },
    },
  });
  const mod: unknown = await import(pathToFileURL(resolve(outDir, 'sim.mjs')).href);
  if (typeof mod !== 'object' || mod === null || !('replay' in mod) || !('createSim' in mod)) {
    throw new Error(`bundle ${name} lacks replay/createSim`);
  }
  const { replay, createSim: create } = mod;
  if (typeof replay !== 'function' || typeof create !== 'function') throw new Error(`bundle ${name} exports are not functions`);
  return { replay: (c, l) => replay(c, l), createSim: (c) => create(c) };
};

const eq = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

const main = async (): Promise<void> => {
  const started = Date.now();
  rmSync(CACHE, { recursive: true, force: true });
  mkdirSync(CACHE, { recursive: true });

  console.log(`generating ${COUNT} logs (seed ${SEED})...`);
  const logs = generateLogs(SEED, COUNT);
  console.log(`  generated in ${Date.now() - started}ms`);

  console.log('bundling sim (browser es2020 + node22 ssr, minified)...');
  const [browser, node] = await Promise.all([bundle('browser', false), bundle('node', true)]);

  const diffs: string[] = [];
  const note = (g: GeneratedLog, what: string): void => {
    diffs.push(`#${g.index} day=${g.config.day} raid=${g.raidKind} tutorial=${g.config.isTutorial} len=${g.log.length}: ${what}`);
  };

  let ticks = 0;
  let rejected = 0;
  let poisoned = 0;
  const configs = new Set<string>();
  const outcomes = { victory: 0, defeat: 0 };

  for (const g of logs) {
    configs.add(`${g.config.day}|${g.raidKind}|${g.config.isTutorial}`);
    rejected += g.rejected;

    const a = attempt(replaySource, g.config, g.log);
    const b = attempt(replaySource, g.config, g.log);
    const br = attempt(browser.replay, g.config, g.log);
    const nd = attempt(node.replay, g.config, g.log);

    if (!('result' in a)) {
      note(g, `source replay threw on a legal log: ${a.error}`);
      continue;
    }
    ticks += a.result.ticks;
    outcomes[a.result.outcome] += 1;

    if (!eq(a, b)) note(g, `in-process replays differ ${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
    if (!eq(a, br)) note(g, `browser bundle differs: ${JSON.stringify(br)} vs source ${JSON.stringify(a)}`);
    if (!eq(a, nd)) note(g, `node bundle differs: ${JSON.stringify(nd)} vs source ${JSON.stringify(a)}`);

    const { live } = g;
    const r = a.result;
    if (
      live.outcome !== r.outcome || live.castleHp !== r.castleHp || live.goldRemaining !== r.goldRemaining ||
      live.waveReached !== r.waveReached || live.ticks !== r.ticks
    ) {
      note(g, `replay differs from live sim: live ${JSON.stringify(live)} vs ${JSON.stringify(r)}`);
    }

    // Illegal command appended to every 5th log must be rejected identically everywhere.
    if (g.index % 5 === 0) {
      poisoned += 1;
      const lastTick = g.log.at(-1)?.tick ?? 0;
      const poison: InputLog = [...g.log, { tick: lastTick, cmd: { type: 'build', slot: 99, hero: 'ranger' } }];
      const pa = attempt(replaySource, g.config, poison);
      const pb = attempt(browser.replay, g.config, poison);
      const pn = attempt(node.replay, g.config, poison);
      if (!('error' in pa)) note(g, 'illegal command was not rejected by source replay');
      if (!eq(pa, pb) || !eq(pa, pn)) note(g, `illegal-command outcome differs: ${JSON.stringify([pa, pb, pn])}`);
    }
  }

  const secs = ((Date.now() - started) / 1000).toFixed(1);
  console.log('\n=== determinism summary ===');
  console.log(`logs:            ${logs.length} (seed ${SEED})`);
  console.log(`distinct configs:${' '}${configs.size} (days x raid kind x tutorial)`);
  console.log(`total ticks:     ${ticks}`);
  console.log(`outcomes:        ${outcomes.victory} victory / ${outcomes.defeat} defeat`);
  console.log(`rejected live cmds: ${rejected}; poisoned logs checked: ${poisoned}`);
  console.log(`replays/log:     2 in-process + browser bundle + node bundle`);
  console.log(`desyncs:         ${diffs.length}`);
  for (const d of diffs.slice(0, 5)) console.log(`  - ${d}`);
  console.log(`time:            ${secs}s`);
  process.exit(diffs.length > 0 ? 1 : 0);
};

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
