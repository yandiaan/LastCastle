import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BUILTIN_DEFAULT_RAID, buildDailySpec } from '../../shared/daily';
import { FUSION_RECIPES, HERO_STATS } from '../../shared/content';
import type { Command, DailySpec, DayKey, HeroId, InputLog } from '../../shared/types';
import { SLOT_COUNT } from '../../shared/types';
import { keys } from '../core/keys';

// ---------------------------------------------------------------------------
// In-memory fake Devvit server. The sim is NOT mocked: /api/run/submit replays with the real one.
// ---------------------------------------------------------------------------

const fakeStore = vi.hoisted(() => {
  const strings = new Map<string, string>();
  const hashes = new Map<string, Map<string, string>>();
  const zsets = new Map<string, Map<string, number>>();

  const getSortedAscending = (key: string): { member: string; score: number }[] => {
    const map = zsets.get(key);
    if (!map) return [];
    return [...map.entries()]
      .map(([member, score]) => ({ member, score }))
      .sort((a, b) => (a.score !== b.score ? a.score - b.score : a.member.localeCompare(b.member)));
  };

  const getHash = (key: string): Map<string, string> => {
    let map = hashes.get(key);
    if (!map) {
      map = new Map<string, string>();
      hashes.set(key, map);
    }
    return map;
  };

  const state: {
    userId: string | undefined;
    username: string | undefined;
    day: DayKey;
    spec: DailySpec | undefined;
  } = { userId: 't2_alice', username: 'alice', day: '2026-12-04', spec: undefined };

  const redis = {
    get: async (key: string): Promise<string | undefined> => strings.get(key),
    set: async (key: string, value: string): Promise<string> => {
      strings.set(key, value);
      return 'OK';
    },
    expire: async (): Promise<void> => {},
    hGet: async (key: string, field: string): Promise<string | undefined> =>
      hashes.get(key)?.get(field),
    hGetAll: async (key: string): Promise<Record<string, string>> =>
      Object.fromEntries(hashes.get(key)?.entries() ?? []),
    hSet: async (key: string, fieldValues: Record<string, string>): Promise<number> => {
      const map = getHash(key);
      let added = 0;
      for (const [field, value] of Object.entries(fieldValues)) {
        if (!map.has(field)) added += 1;
        map.set(field, value);
      }
      return added;
    },
    hSetNX: async (key: string, field: string, value: string): Promise<number> => {
      const map = getHash(key);
      if (map.has(field)) return 0;
      map.set(field, value);
      return 1;
    },
    hIncrBy: async (key: string, field: string, increment: number): Promise<number> => {
      const map = getHash(key);
      const next = Number(map.get(field) ?? '0') + increment;
      map.set(field, String(next));
      return next;
    },
    zAdd: async (key: string, ...members: { member: string; score: number }[]): Promise<number> => {
      let map = zsets.get(key);
      if (!map) {
        map = new Map<string, number>();
        zsets.set(key, map);
      }
      let added = 0;
      for (const m of members) {
        if (!map.has(m.member)) added += 1;
        map.set(m.member, m.score);
      }
      return added;
    },
    zCard: async (key: string): Promise<number> => zsets.get(key)?.size ?? 0,
    zScore: async (key: string, member: string): Promise<number | undefined> =>
      zsets.get(key)?.get(member),
    zRank: async (key: string, member: string): Promise<number | undefined> => {
      const idx = getSortedAscending(key).findIndex((item) => item.member === member);
      return idx >= 0 ? idx : undefined;
    },
    zRange: async (
      key: string,
      start: number,
      stop: number,
      options?: { reverse?: boolean }
    ): Promise<{ member: string; score: number }[]> => {
      const sorted = getSortedAscending(key);
      const ordered = options?.reverse ? [...sorted].reverse() : sorted;
      const normalizedStop = stop < 0 ? ordered.length + stop : stop;
      return ordered.slice(start, normalizedStop + 1);
    },
  };

  const reset = () => {
    strings.clear();
    hashes.clear();
    zsets.clear();
    state.userId = 't2_alice';
    state.username = 'alice';
  };

  return { strings, hashes, zsets, state, redis, reset };
});

vi.mock('@devvit/web/server', () => ({
  redis: fakeStore.redis,
  reddit: { getCurrentUsername: async () => fakeStore.state.username },
  context: {
    get userId() {
      return fakeStore.state.userId;
    },
  },
}));

vi.mock('../core/day', () => ({
  getActiveDay: async () => {
    const { spec, day } = fakeStore.state;
    if (spec === undefined) throw new Error('test did not set an active spec');
    return { day, spec };
  },
}));

import { createSim, replay, type SimConfig } from '../../shared/sim';
import { api } from '../routes/api';
import { MAX_LOG_ENTRIES } from './validate';

const postJson = (path: string, body: unknown) =>
  api.request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

const DAY: DayKey = '2026-12-04';
const OTHER_DAY: DayKey = '2026-12-09';

const specFor = (day: DayKey): DailySpec => buildDailySpec({ day, raid: BUILTIN_DEFAULT_RAID });

const setActive = (spec: DailySpec) => {
  fakeStore.state.day = spec.day;
  fakeStore.state.spec = spec;
};

// ---------------------------------------------------------------------------
// Bot: drives a live sim the way the client session does (log = accepted commands at the
// snapshot tick; clientScore = replay(config, log).score as in client/game/bridge.ts).
// ---------------------------------------------------------------------------

type BotMode = 'victory' | 'idle' | 'churn' | 'slow';

type BotRun = {
  log: InputLog;
  clientScore: number;
  outcome: 'victory' | 'defeat';
  ticks: number;
  fusions: number;
};

const runBot = (spec: DailySpec, mode: BotMode): BotRun => {
  const config: SimConfig = { ...spec, isTutorial: false };
  const sim = createSim(config);
  const log: InputLog = [];
  let fusions = 0;

  const apply = (cmd: Command): boolean => {
    const { tick } = sim.snapshot();
    if (!sim.apply(cmd).ok) return false;
    log.push({ tick, cmd });
    if (cmd.type === 'fuse') fusions += 1;
    return true;
  };

  // Adjacent slot pairs are (0,1) (2,3) (4,5) (6,7); give each pair a fusion recipe when the rotation allows.
  const recipes = Object.values(FUSION_RECIPES).filter(
    ([a, b]) => spec.heroes.includes(a) && spec.heroes.includes(b)
  );
  const heroForSlot = (slot: number): HeroId | undefined => {
    const pair = Math.floor(slot / 2);
    const recipe = recipes[pair % Math.max(recipes.length, 1)];
    if (recipe !== undefined) return recipe[slot % 2];
    return spec.heroes[slot % spec.heroes.length];
  };

  const spendGold = () => {
    for (let guard = 0; guard < 200; guard += 1) {
      const snap = sim.snapshot();
      let acted = false;
      for (let slot = 0; slot < SLOT_COUNT && !acted; slot += 1) {
        const partner = snap.heroes[slot]?.fusablePartners[0];
        if (partner !== undefined) acted = apply({ type: 'fuse', slot, with: partner });
      }
      for (let slot = 0; slot < 4 && !acted; slot += 1) {
        const hero = heroForSlot(slot);
        if (!snap.heroes[slot] && hero !== undefined) acted = apply({ type: 'build', slot, hero });
      }
      for (let slot = 0; slot < SLOT_COUNT && !acted; slot += 1) {
        if (snap.heroes[slot] && !snap.heroes[slot]?.promoted) {
          acted = apply({ type: 'promote', slot });
        }
      }
      for (let slot = 4; slot < SLOT_COUNT && !acted; slot += 1) {
        const hero = heroForSlot(slot);
        if (!snap.heroes[slot] && hero !== undefined) acted = apply({ type: 'build', slot, hero });
      }
      if (!acted) return;
    }
  };

  // Sell the weakest slot and rebuild it so a single run logs many commands.
  const churn = () => {
    for (let slot = 0; slot < SLOT_COUNT; slot += 1) {
      const snap = sim.snapshot();
      const hero = heroForSlot(slot);
      if (snap.heroes[slot] && hero !== undefined && apply({ type: 'sell', slot })) {
        apply({ type: 'build', slot, hero });
      }
    }
  };

  let lastDecisionWave = 0;
  while (!sim.done && sim.snapshot().tick < 30_000) {
    const snap = sim.snapshot();
    if (snap.phase === 'build' && snap.waveIndex !== lastDecisionWave) {
      lastDecisionWave = snap.waveIndex;
      if (mode !== 'idle') {
        if (mode === 'churn') churn();
        spendGold();
        // 'slow' lets the 15 s build timer expire every wave (longest legit run, no early-start bonus).
        if (mode === 'slow') {
          sim.step();
          continue;
        }
        apply({ type: 'startWave' });
      } else {
        apply({ type: 'startWave' });
      }
    }
    sim.step();
  }

  const final = sim.snapshot();
  const clientScore = replay(config, log).score;
  return {
    log,
    clientScore,
    outcome: final.phase === 'victory' ? 'victory' : 'defeat',
    ticks: final.tick,
    fusions,
  };
};

const startRanked = async (): Promise<string> => {
  await fakeStore.redis.hSet(keys.user('t2_alice'), { tutorialDone: '1' });
  const res = await postJson('/run/start', { mode: 'auto' });
  expect(res.status).toBe(200);
  const body = await res.json();
  expect(body.ranked).toBe(true);
  return body.runId;
};

const submit = (runId: string, log: unknown, clientScore: number) =>
  postJson('/run/submit', { runId, log, clientScore });

describe('POST /api/run/submit end to end with the real sim (B-04)', () => {
  beforeEach(() => {
    fakeStore.reset();
    setActive(specFor(DAY));
  });

  it('verifies a valid victory log and a valid defeat log: server score equals client score', async () => {
    const spec = specFor(DAY);
    const victory = runBot(spec, 'victory');
    const defeat = runBot(spec, 'idle');
    expect(victory.outcome).toBe('victory');
    expect(defeat.outcome).toBe('defeat');

    const runId = await startRanked();
    const res = await submit(runId, victory.log, victory.clientScore);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.verified).toBe(true);
    expect(body.score).toBe(victory.clientScore);
    expect(body.result.score).toBe(victory.clientScore);
    expect(body.result.outcome).toBe('victory');
    expect(body.result.ticks).toBe(victory.ticks);
    expect(body.rank).toBe(1);

    const lb = await fakeStore.redis.zRange(keys.dayLeaderboard(DAY), 0, -1);
    expect(lb.map((e) => e.member)).toEqual(['t2_alice']);
    const stats = await fakeStore.redis.hGetAll(keys.dayRaidStats(DAY));
    expect(stats.runs).toBe('1');
    expect(stats.hpDestroyed).toBe(String(body.result.hpLostWave8));

    // Second user, defeat log
    fakeStore.state.userId = 't2_bob';
    fakeStore.state.username = 'bob';
    await fakeStore.redis.hSet(keys.user('t2_bob'), { tutorialDone: '1' });
    const bobStart = await (await postJson('/run/start', { mode: 'auto' })).json();
    const bobRes = await submit(bobStart.runId, defeat.log, defeat.clientScore);
    expect(bobRes.status).toBe(200);
    const bob = await bobRes.json();
    expect(bob.score).toBe(defeat.clientScore);
    expect(bob.result.outcome).toBe('defeat');
    expect(bob.result.castleHp).toBe(0);
    expect(bob.rank).toBe(2);

    const after = await fakeStore.redis.hGetAll(keys.dayRaidStats(DAY));
    expect(after.runs).toBe('2');
    expect(after.fallen ?? '0').toBe(String(bob.result.waveReached === 8 ? 1 : 0));
    expect(await fakeStore.redis.zCard(keys.dayLeaderboard(DAY))).toBe(2);
  });

  it('ignores an inflated clientScore and scores from the replay', async () => {
    const run = runBot(specFor(DAY), 'victory');
    const runId = await startRanked();
    const res = await submit(runId, run.log, 9_999_999);
    expect(res.status).toBe(200);
    expect((await res.json()).score).toBe(run.clientScore);
  });

  it('accepts the longest legit runs (churn, fusions, no early start) well inside the log and tick limits', async () => {
    const modes: BotMode[] = ['victory', 'churn', 'slow'];
    let longest: { day: DayKey; run: BotRun } | undefined;
    let fused: { day: DayKey; run: BotRun } | undefined;
    let maxTicks = 0;
    for (let d = 1; d <= 20; d += 1) {
      const day: DayKey = `2026-12-${String(d).padStart(2, '0')}`;
      for (const mode of modes) {
        const run = runBot(specFor(day), mode);
        maxTicks = Math.max(maxTicks, run.ticks);
        if (longest === undefined || run.log.length > longest.run.log.length) longest = { day, run };
        if (run.fusions > 0 && (fused === undefined || run.log.length > fused.run.log.length)) {
          fused = { day, run };
        }
      }
    }
    if (longest === undefined || fused === undefined) throw new Error('bot produced no fusion run');
    // Numbers for the B-04 report: legit logs vs MAX_LOG_ENTRIES and MAX_RUN_TICKS (36000).
    console.log(
      `longest log ${longest.run.log.length} entries; fusion run ${fused.run.log.length} entries ` +
        `(${fused.run.fusions} fusions); max ticks ${maxTicks}; limits ${MAX_LOG_ENTRIES} entries / 36000 ticks`
    );
    expect(longest.run.log.length).toBeLessThan(MAX_LOG_ENTRIES / 10);
    expect(maxTicks).toBeLessThan(36_000);

    for (const { day, run } of [longest, fused]) {
      fakeStore.reset();
      setActive(specFor(day));
      const res = await submit(await startRanked(), run.log, run.clientScore);
      expect(res.status).toBe(200);
      expect((await res.json()).score).toBe(run.clientScore);
    }
  });

  describe('tampered logs', () => {
    const rejectsWithoutSideEffects = async (status: number, runId: string, log: unknown) => {
      const res = await submit(runId, log, 999_999);
      expect(res.status).toBe(status);
      expect(await fakeStore.redis.zCard(keys.dayLeaderboard(DAY))).toBe(0);
      expect(await fakeStore.redis.hGetAll(keys.dayRaidStats(DAY))).toEqual({});
      return res;
    };

    it('rejects a command the live sim would refuse (build without gold) with 422 and allows a clean retry', async () => {
      const run = runBot(specFor(DAY), 'victory');
      const hero = specFor(DAY).heroes[0];
      // Gold is 120 at the start; 3 builds at tick 0 cannot all be afforded.
      const broke: InputLog = [
        { tick: 0, cmd: { type: 'build', slot: 0, hero } },
        { tick: 0, cmd: { type: 'build', slot: 1, hero } },
        { tick: 0, cmd: { type: 'build', slot: 2, hero } },
        { tick: 0, cmd: { type: 'build', slot: 3, hero } },
        ...run.log,
      ];
      expect(HERO_STATS[hero].cost * 4).toBeGreaterThan(120);
      const runId = await startRanked();
      const res = await rejectsWithoutSideEffects(422, runId, broke);
      expect(await res.json()).toEqual({ status: 'error', message: 'Run could not be verified' });

      // The run is not burned: the legit log still verifies afterwards.
      expect((await fakeStore.redis.hGetAll(keys.run(runId))).submitted).toBeUndefined();
      const ok = await submit(runId, run.log, run.clientScore);
      expect(ok.status).toBe(200);
    });

    it('rejects out-of-order ticks with 400', async () => {
      const run = runBot(specFor(DAY), 'victory');
      const swapped = [...run.log];
      const last = swapped.length - 1;
      const a = swapped[last];
      const b = swapped[0];
      if (a === undefined || b === undefined) throw new Error('log too short');
      swapped[0] = a;
      swapped[last] = b;
      const res = await rejectsWithoutSideEffects(400, await startRanked(), swapped);
      expect((await res.json()).message).toMatch(/non-decreasing/);
    });

    it('rejects commands scheduled beyond the end of the run or the tick cap', async () => {
      const run = runBot(specFor(DAY), 'victory');
      const runId = await startRanked();
      const trailing: InputLog = [...run.log, { tick: run.ticks + 500, cmd: { type: 'startWave' } }];
      await rejectsWithoutSideEffects(422, runId, trailing);
      const capped: InputLog = [...run.log, { tick: 36_001, cmd: { type: 'startWave' } }];
      await rejectsWithoutSideEffects(422, runId, capped);
      const hugeTick: InputLog = [{ tick: Number.MAX_SAFE_INTEGER, cmd: { type: 'startWave' } }];
      await rejectsWithoutSideEffects(422, runId, hugeTick);
    });

    it('rejects unknown command types, fractional ticks, bad slots and heroes outside the rotation with 400', async () => {
      const runId = await startRanked();
      const outsider = ['ranger', 'knight', 'rogue', 'frostMage', 'pyromancer', 'cleric'].find(
        (id) => !specFor(DAY).heroes.some((h) => h === id)
      );
      const bad: unknown[] = [
        [{ tick: 0, cmd: { type: 'teleport' } }],
        [{ tick: 0.5, cmd: { type: 'startWave' } }],
        [{ tick: -1, cmd: { type: 'startWave' } }],
        [{ tick: 0, cmd: { type: 'sell', slot: SLOT_COUNT } }],
        [{ tick: 0, cmd: { type: 'build', slot: 0, hero: outsider } }],
        [{ tick: 0, cmd: { type: 'build', slot: 0, hero: 'paladin' } }],
        ['nope'],
      ];
      for (const log of bad) {
        await rejectsWithoutSideEffects(400, runId, log);
      }
    });

    it('rejects an oversized log with 400', async () => {
      const runId = await startRanked();
      const log = Array.from({ length: MAX_LOG_ENTRIES + 1 }, () => ({
        tick: 0,
        cmd: { type: 'startWave' },
      }));
      const res = await rejectsWithoutSideEffects(400, runId, log);
      expect((await res.json()).message).toMatch(/exceeds maximum/);
    });

    it('scores a log recorded for a different day only as the server replay of the run day says', async () => {
      const dayA = specFor(DAY);
      const dayB = specFor(OTHER_DAY);
      const foreign = runBot(dayB, 'victory');
      const runId = await startRanked(); // run belongs to DAY (active spec)
      const res = await submit(runId, foreign.log, foreign.clientScore);

      let expectedScore: number | undefined;
      try {
        expectedScore = replay({ ...dayA, isTutorial: false }, foreign.log).score;
      } catch {
        expectedScore = undefined;
      }
      const heroesCompatible = foreign.log.every(
        (entry) =>
          entry.cmd.type !== 'build' ||
          dayA.heroes.some((h) => entry.cmd.type === 'build' && h === entry.cmd.hero)
      );

      if (!heroesCompatible) {
        expect(res.status).toBe(400);
      } else if (expectedScore === undefined) {
        expect(res.status).toBe(422);
      } else {
        expect(res.status).toBe(200);
        // Server spec decides the score even when it differs from what the client claimed.
        expect((await res.json()).score).toBe(expectedScore);
      }
      if (res.status !== 200) {
        expect(await fakeStore.redis.zCard(keys.dayLeaderboard(DAY))).toBe(0);
      }
    });

    it('replays against the stored spec of the run day after the active day rolled over', async () => {
      const dayA = specFor(DAY);
      const run = runBot(dayA, 'victory');
      const runId = await startRanked();
      await fakeStore.redis.set(keys.daySpec(DAY), JSON.stringify(dayA));
      setActive(specFor(OTHER_DAY));

      const res = await submit(runId, run.log, run.clientScore);
      expect(res.status).toBe(200);
      expect((await res.json()).score).toBe(run.clientScore);
      // Leaderboard and raid stats go to the run's day, not the new active day.
      expect(await fakeStore.redis.zCard(keys.dayLeaderboard(DAY))).toBe(1);
      expect(await fakeStore.redis.zCard(keys.dayLeaderboard(OTHER_DAY))).toBe(0);
    });

    it('rejects a duplicate submit of a verified run with 409', async () => {
      const run = runBot(specFor(DAY), 'victory');
      const runId = await startRanked();
      expect((await submit(runId, run.log, run.clientScore)).status).toBe(200);
      expect((await submit(runId, run.log, run.clientScore)).status).toBe(409);
      expect(await fakeStore.redis.zCard(keys.dayLeaderboard(DAY))).toBe(1);
    });
  });
});
