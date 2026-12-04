import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BUILTIN_DEFAULT_RAID, buildDailySpec } from '../../shared/daily';
import type { DailySpec, DayKey, RunResult } from '../../shared/types';
import { keys } from '../core/keys';

// ---------------------------------------------------------------------------
// In-memory fake Devvit server + day + sim mocks
// ---------------------------------------------------------------------------

const fakeStore = vi.hoisted(() => {
  const strings = new Map<string, string>();
  const expirations = new Map<string, number>();
  const hashes = new Map<string, Map<string, string>>();
  const zsets = new Map<string, Map<string, number>>();

  const getSortedAscending = (key: string): { member: string; score: number }[] => {
    const map = zsets.get(key);
    if (!map) return [];
    return [...map.entries()]
      .map(([member, score]) => ({ member, score }))
      .sort((a, b) => (a.score !== b.score ? a.score - b.score : a.member.localeCompare(b.member)));
  };

  const state: {
    userId: string | undefined;
    username: string | undefined;
    day: DayKey;
    spec: DailySpec;
    replayImpl: (() => RunResult) | undefined;
  } = {
    userId: 't2_alice',
    username: 'alice',
    day: '2026-12-04',
    spec: {
      day: '2026-12-04',
      dayIndex: 1,
      seed: 1,
      heroes: ['ranger', 'knight', 'frostMage', 'pyromancer'],
      modifier: 'blessing',
      waves: Array.from({ length: 8 }, () => ({ units: [{ unit: 'goblin', traits: [] }] })),
      raid: { units: [{ unit: 'goblin', traits: [] }] },
    },
    replayImpl: undefined,
  };

  const redis = {
    get: async (key: string): Promise<string | undefined> => strings.get(key),
    set: async (key: string, value: string): Promise<string> => {
      strings.set(key, value);
      return 'OK';
    },
    expire: async (key: string, seconds: number): Promise<void> => {
      expirations.set(key, seconds);
    },
    hGet: async (key: string, field: string): Promise<string | undefined> =>
      hashes.get(key)?.get(field),
    hGetAll: async (key: string): Promise<Record<string, string>> => {
      const map = hashes.get(key);
      if (!map) return {};
      const out: Record<string, string> = {};
      for (const [k, v] of map.entries()) {
        out[k] = v;
      }
      return out;
    },
    hSet: async (key: string, fieldValues: Record<string, string>): Promise<number> => {
      let map = hashes.get(key);
      if (!map) {
        map = new Map<string, string>();
        hashes.set(key, map);
      }
      let added = 0;
      for (const [field, value] of Object.entries(fieldValues)) {
        if (!map.has(field)) added += 1;
        map.set(field, value);
      }
      return added;
    },
    hSetNX: async (key: string, field: string, value: string): Promise<number> => {
      let map = hashes.get(key);
      if (!map) {
        map = new Map<string, string>();
        hashes.set(key, map);
      }
      if (map.has(field)) {
        return 0;
      }
      map.set(field, value);
      return 1;
    },
    hIncrBy: async (key: string, field: string, increment: number): Promise<number> => {
      let map = hashes.get(key);
      if (!map) {
        map = new Map<string, string>();
        hashes.set(key, map);
      }
      const prev = Number(map.get(field) ?? '0');
      const next = prev + increment;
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
      const sorted = getSortedAscending(key);
      const idx = sorted.findIndex((item) => item.member === member);
      return idx >= 0 ? idx : undefined;
    },
    zRange: async (
      key: string,
      start: number,
      stop: number,
      options?: { reverse?: boolean; by?: 'score' | 'lex' | 'rank' }
    ): Promise<{ member: string; score: number }[]> => {
      const sorted = getSortedAscending(key);
      const ordered = options?.reverse ? [...sorted].reverse() : sorted;
      const len = ordered.length;
      const normalizedStop = stop < 0 ? len + stop : stop;
      return ordered.slice(start, normalizedStop + 1);
    },
  };

  const reset = () => {
    strings.clear();
    expirations.clear();
    hashes.clear();
    zsets.clear();
    state.userId = 't2_alice';
    state.username = 'alice';
    state.replayImpl = undefined;
  };

  return { strings, expirations, hashes, zsets, state, redis, reset };
});

vi.mock('@devvit/web/server', () => ({
  redis: fakeStore.redis,
  reddit: {
    getCurrentUsername: async () => fakeStore.state.username,
  },
  context: {
    get userId() {
      return fakeStore.state.userId;
    },
  },
}));

vi.mock('../core/day', () => ({
  getActiveDay: async () => ({
    day: fakeStore.state.day,
    spec: fakeStore.state.spec,
  }),
}));

vi.mock('../../shared/sim', () => ({
  replay: () => {
    if (fakeStore.state.replayImpl !== undefined) {
      return fakeStore.state.replayImpl();
    }
    throw new Error('replay: not implemented (A-04)');
  },
}));

import { api } from '../routes/api';

const postJson = (path: string, body: unknown) =>
  api.request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

const makeResult = (overrides?: Partial<RunResult>): RunResult => ({
  outcome: 'victory',
  castleHp: 18,
  goldRemaining: 120,
  killedRaidCost: 80,
  hpLostWave8: 2,
  waveReached: 8,
  ticks: 5400,
  score: 18_920,
  ...overrides,
});

describe('/api/* server routes', () => {
  beforeEach(() => {
    fakeStore.reset();
    const spec = buildDailySpec({ day: '2026-12-04', raid: BUILTIN_DEFAULT_RAID });
    fakeStore.state.day = '2026-12-04';
    fakeStore.state.spec = spec;
  });

  describe('POST /run/start', () => {
    it('locks ranked on first post-tutorial run and returns ranked:false on a second start the same day', async () => {
      await fakeStore.redis.hSet(keys.user('t2_alice'), { tutorialDone: '1' });

      const firstRes = await postJson('/run/start', { mode: 'auto' });
      expect(firstRes.status).toBe(200);
      const first = await firstRes.json();
      expect(first.ranked).toBe(true);
      expect(first.tutorial).toBe(false);
      expect(typeof first.runId).toBe('string');
      expect(fakeStore.expirations.get(keys.run(first.runId))).toBe(48 * 60 * 60);

      const userAfterFirst = await fakeStore.redis.hGetAll(keys.user('t2_alice'));
      expect(userAfterFirst.streak).toBe('1');
      expect(userAfterFirst.lastDay).toBe('2026-12-04');
      expect(userAfterFirst.username).toBe('alice');

      const secondRes = await postJson('/run/start', { mode: 'auto' });
      expect(secondRes.status).toBe(200);
      const second = await secondRes.json();
      expect(second.ranked).toBe(false);
      expect(second.tutorial).toBe(false);
      expect(second.runId).not.toBe(first.runId);

      // Next consecutive day increments streak
      const day2Spec = buildDailySpec({ day: '2026-12-05', raid: BUILTIN_DEFAULT_RAID });
      fakeStore.state.day = '2026-12-05';
      fakeStore.state.spec = day2Spec;

      const day2Res = await postJson('/run/start', { mode: 'auto' });
      const day2Start = await day2Res.json();
      expect(day2Start.ranked).toBe(true);
      expect((await fakeStore.redis.hGetAll(keys.user('t2_alice'))).streak).toBe('2');
    });

    it('starts first-ever logged-in run as tutorial without consuming ranked, and logged-out as practice', async () => {
      const tutRes = await postJson('/run/start', { mode: 'auto' });
      const tut = await tutRes.json();
      expect(tut).toMatchObject({ tutorial: true, ranked: false });
      expect(await fakeStore.redis.hGet(keys.dayRanked('2026-12-04'), 't2_alice')).toBeUndefined();

      fakeStore.state.userId = undefined;
      fakeStore.state.username = undefined;
      const anonRes = await postJson('/run/start', { mode: 'auto' });
      const anon = await anonRes.json();
      expect(anon).toMatchObject({ tutorial: false, ranked: false });
    });
  });

  describe('GET /today', () => {
    it('returns logged-out defaults without username and logged-in state with warlordStats when warlord exists', async () => {
      fakeStore.state.userId = undefined;
      fakeStore.state.username = undefined;

      const anonRes = await api.request('/today');
      expect(anonRes.status).toBe(200);
      const anonBody = await anonRes.json();
      expect(anonBody.me).toEqual({
        rankedUsed: false,
        tutorialDone: false,
        streak: 0,
        hasRaid: false,
        settings: { sound: true, reducedMotion: false },
      });
      expect('warlordStats' in anonBody).toBe(false);

      // Switch to a day with a Warlord and logged-in user
      const warlord = { userId: 't2_champ', username: 'iron_duke', day: '2026-12-04' };
      const day2Spec = buildDailySpec({
        day: '2026-12-05',
        raid: BUILTIN_DEFAULT_RAID,
        warlord,
      });
      fakeStore.state.day = '2026-12-05';
      fakeStore.state.spec = day2Spec;
      fakeStore.state.userId = 't2_alice';
      fakeStore.state.username = 'alice';

      await fakeStore.redis.hSet(keys.dayRaidStats('2026-12-05'), {
        runs: '4',
        hpDestroyed: '15',
        breached: '3',
        fallen: '1',
      });
      await fakeStore.redis.hSet(keys.user('t2_alice'), {
        tutorialDone: '1',
        streak: '3',
        sound: '0',
        reducedMotion: '1',
      });

      const authRes = await api.request('/today');
      expect(authRes.status).toBe(200);
      const authBody = await authRes.json();
      expect(authBody.warlord).toEqual(warlord);
      expect(authBody.warlordStats).toEqual({
        runs: 4,
        hpDestroyed: 15,
        breached: 3,
        fallen: 1,
      });
      expect(authBody.me).toMatchObject({
        username: 'alice',
        rankedUsed: false,
        tutorialDone: true,
        streak: 3,
        hasRaid: false,
        settings: { sound: false, reducedMotion: true },
      });
    });
  });

  describe('POST /run/submit and GET /leaderboard', () => {
    it('returns 503 Verification unavailable when replay throws and never trusts clientScore', async () => {
      await fakeStore.redis.hSet(keys.user('t2_alice'), { tutorialDone: '1' });
      const start = await (await postJson('/run/start', { mode: 'auto' })).json();

      const submitRes = await postJson('/run/submit', {
        runId: start.runId,
        log: [{ tick: 0, cmd: { type: 'startWave' } }],
        clientScore: 999_999,
      });
      expect(submitRes.status).toBe(503);
      expect(await submitRes.json()).toEqual({
        status: 'error',
        message: 'Verification unavailable',
      });
      expect(await fakeStore.redis.zCard(keys.dayLeaderboard('2026-12-04'))).toBe(0);
    });

    it('scores ranked runs from replay, breaks ties by earliest submission, updates raidStats, and blocks duplicate submit', async () => {
      // Complete tutorial first
      const tutStart = await (await postJson('/run/start', { mode: 'auto' })).json();
      fakeStore.state.replayImpl = () => makeResult({ score: 15_000 });
      const tutSubmitRes = await postJson('/run/submit', {
        runId: tutStart.runId,
        log: [{ tick: 0, cmd: { type: 'startWave' } }],
        clientScore: 15_000,
      });
      expect(tutSubmitRes.status).toBe(200);
      const tutSubmit = await tutSubmitRes.json();
      expect(tutSubmit.verified).toBe(true);
      expect('rank' in tutSubmit).toBe(false);
      expect((await fakeStore.redis.hGetAll(keys.user('t2_alice'))).tutorialDone).toBe('1');

      // Alice ranked run: score 20,000 (early tie-breaker)
      const aliceStart = await (await postJson('/run/start', { mode: 'auto' })).json();
      expect(aliceStart.ranked).toBe(true);
      fakeStore.state.replayImpl = () =>
        makeResult({ score: 20_000, hpLostWave8: 3, castleHp: 17, waveReached: 8 });

      const aliceSubmitRes = await postJson('/run/submit', {
        runId: aliceStart.runId,
        log: [
          { tick: 0, cmd: { type: 'build', slot: 0, hero: fakeStore.state.spec.heroes[0] } },
          { tick: 10, cmd: { type: 'startWave' } },
        ],
        clientScore: 1, // ignored in favor of replay score
      });
      expect(aliceSubmitRes.status).toBe(200);
      const aliceSubmit = await aliceSubmitRes.json();
      expect(aliceSubmit.score).toBe(20_000);
      expect(aliceSubmit.rank).toBe(1);
      expect(aliceSubmit.verified).toBe(true);

      // Duplicate submission rejected with 409
      const dupRes = await postJson('/run/submit', {
        runId: aliceStart.runId,
        log: [],
        clientScore: 20_000,
      });
      expect(dupRes.status).toBe(409);

      // Bob ranked run: exact same score 20,000 submitted later -> rank 2; fallen in wave 8
      fakeStore.state.userId = 't2_bob';
      fakeStore.state.username = 'bob';
      await fakeStore.redis.hSet(keys.user('t2_bob'), { tutorialDone: '1' });
      const bobStart = await (await postJson('/run/start', { mode: 'auto' })).json();
      fakeStore.state.replayImpl = () =>
        makeResult({
          outcome: 'defeat',
          score: 20_000,
          hpLostWave8: 10,
          castleHp: 0,
          waveReached: 8,
        });

      const bobSubmit = await (
        await postJson('/run/submit', {
          runId: bobStart.runId,
          log: [],
          clientScore: 20_000,
        })
      ).json();
      expect(bobSubmit.rank).toBe(2);

      // Check raidStats aggregation
      const stats = await fakeStore.redis.hGetAll(keys.dayRaidStats('2026-12-04'));
      expect(stats.runs).toBe('2');
      expect(stats.hpDestroyed).toBe('13');
      expect(stats.breached).toBe('2');
      expect(stats.fallen).toBe('1');

      // Check GET /leaderboard?scope=today&limit=1 (Bob is rank 2, outside limit=1, so me is populated)
      const lbRes = await api.request('/leaderboard?scope=today&limit=1');
      expect(lbRes.status).toBe(200);
      const lb = await lbRes.json();
      expect(lb).toEqual({
        scope: 'today',
        entries: [{ rank: 1, username: 'alice', score: 20_000 }],
        me: { rank: 2, username: 'bob', score: 20_000 },
      });
    });

    it('serves Hall of Warlords descending with warlord username and run counts', async () => {
      const specA = buildDailySpec({
        day: '2026-12-02',
        raid: BUILTIN_DEFAULT_RAID,
        warlord: { userId: 't2_1', username: 'warlord_one', day: '2026-12-01' },
      });
      const specB = buildDailySpec({
        day: '2026-12-03',
        raid: BUILTIN_DEFAULT_RAID,
        warlord: { userId: 't2_2', username: 'warlord_two', day: '2026-12-02' },
      });
      await fakeStore.redis.set(keys.daySpec('2026-12-02'), JSON.stringify(specA));
      await fakeStore.redis.set(keys.daySpec('2026-12-03'), JSON.stringify(specB));
      await fakeStore.redis.hSet(keys.dayRaidStats('2026-12-02'), { runs: '12' });
      await fakeStore.redis.hSet(keys.dayRaidStats('2026-12-03'), { runs: '8' });
      await fakeStore.redis.zAdd(
        keys.warlordsHall(),
        { member: '2026-12-02', score: 425 },
        { member: '2026-12-03', score: 950 }
      );

      const hallRes = await api.request('/leaderboard?scope=warlords&limit=10');
      expect(hallRes.status).toBe(200);
      expect(await hallRes.json()).toEqual({
        scope: 'warlords',
        entries: [
          {
            rank: 1,
            day: '2026-12-03',
            username: 'warlord_two',
            avgHpDestroyed100: 950,
            runs: 8,
          },
          {
            rank: 2,
            day: '2026-12-02',
            username: 'warlord_one',
            avgHpDestroyed100: 425,
            runs: 12,
          },
        ],
      });
    });
  });

  describe('GET /raid/mine, POST /raid, and POST /settings', () => {
    it('enforces login, validates raids via shared validateRaid, and persists valid raids and settings', async () => {
      fakeStore.state.userId = undefined;
      expect((await postJson('/raid', BUILTIN_DEFAULT_RAID)).status).toBe(401);
      expect((await postJson('/settings', { sound: false, reducedMotion: true })).status).toBe(401);

      fakeStore.state.userId = 't2_alice';
      expect(await (await api.request('/raid/mine')).json()).toEqual({ raid: null });

      // Over-budget raid rejected with errors
      const overBudget = {
        units: [
          { unit: 'necromancer', traits: [] },
          { unit: 'skeletonBrute', traits: ['shielded'] },
          { unit: 'skeletonBrute', traits: ['shielded'] },
          { unit: 'skeletonBrute', traits: ['shielded'] },
          { unit: 'goblin', traits: [] },
        ],
      };
      const badRes = await postJson('/raid', overBudget);
      expect(badRes.status).toBe(200);
      const badBody = await badRes.json();
      expect(badBody.ok).toBe(false);
      expect(badBody.errors.length).toBeGreaterThan(0);

      // Valid raid saved and returned by /raid/mine
      const saveRes = await postJson('/raid', BUILTIN_DEFAULT_RAID);
      expect(saveRes.status).toBe(200);
      expect(await saveRes.json()).toEqual({ ok: true });
      expect(await (await api.request('/raid/mine')).json()).toEqual({
        raid: BUILTIN_DEFAULT_RAID,
      });

      // Settings persisted in user hash
      const settingsRes = await postJson('/settings', { sound: false, reducedMotion: true });
      expect(settingsRes.status).toBe(200);
      expect(await settingsRes.json()).toEqual({ ok: true });
      const userHash = await fakeStore.redis.hGetAll(keys.user('t2_alice'));
      expect(userHash).toMatchObject({ sound: '0', reducedMotion: '1' });
    });
  });
});
