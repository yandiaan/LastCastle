import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BUILTIN_DEFAULT_RAID, buildDailySpec, daySeed } from '../../shared/daily';
import type { RaidSpec } from '../../shared/types';

type SubmittedPostRecord = {
  id: string;
  title: string;
  entry?: string;
  postData?: Record<string, unknown>;
  subredditName?: string;
};

const fakeState = vi.hoisted(() => {
  const strings = new Map<string, string>();
  const stringWriteCounts = new Map<string, number>();
  const hashes = new Map<string, Map<string, string>>();
  const zsets = new Map<string, Map<string, number>>();
  const submittedPosts: SubmittedPostRecord[] = [];
  let postCounter = 0;

  const reset = () => {
    strings.clear();
    stringWriteCounts.clear();
    hashes.clear();
    zsets.clear();
    submittedPosts.length = 0;
    postCounter = 0;
  };

  const redis = {
    get: async (key: string): Promise<string | undefined> => strings.get(key),
    set: async (
      key: string,
      value: string,
      options?: { nx?: boolean; xx?: boolean }
    ): Promise<string> => {
      if (options?.nx && strings.has(key)) {
        return '';
      }
      if (options?.xx && !strings.has(key)) {
        return '';
      }
      strings.set(key, value);
      stringWriteCounts.set(key, (stringWriteCounts.get(key) ?? 0) + 1);
      return 'OK';
    },
    hGet: async (key: string, field: string): Promise<string | undefined> =>
      hashes.get(key)?.get(field),
    hSet: async (key: string, fieldValues: Record<string, string>): Promise<number> => {
      let map = hashes.get(key);
      if (map === undefined) {
        map = new Map<string, string>();
        hashes.set(key, map);
      }
      let added = 0;
      for (const [field, val] of Object.entries(fieldValues)) {
        if (!map.has(field)) added += 1;
        map.set(field, val);
      }
      return added;
    },
    hGetAll: async (key: string): Promise<Record<string, string>> => {
      const map = hashes.get(key);
      if (map === undefined) return {};
      return Object.fromEntries(map.entries());
    },
    zAdd: async (
      key: string,
      ...members: Array<{ member: string; score: number }>
    ): Promise<number> => {
      let set = zsets.get(key);
      if (set === undefined) {
        set = new Map<string, number>();
        zsets.set(key, set);
      }
      let added = 0;
      for (const item of members) {
        if (!set.has(item.member)) added += 1;
        set.set(item.member, item.score);
      }
      return added;
    },
    zRange: async (
      key: string,
      start: number | string,
      stop: number | string,
      options?: { reverse?: boolean; by?: 'rank' | 'score' | 'lex' }
    ): Promise<Array<{ member: string; score: number }>> => {
      const set = zsets.get(key);
      if (set === undefined) return [];
      const entries = Array.from(set.entries()).map(([member, score]) => ({ member, score }));
      entries.sort((a, b) => (options?.reverse ? b.score - a.score : a.score - b.score));
      const startIdx = Number(start);
      const rawStop = Number(stop);
      const endIdx = rawStop < 0 ? entries.length + rawStop : rawStop;
      if (endIdx < startIdx) return [];
      return entries.slice(startIdx, endIdx + 1);
    },
    zScore: async (key: string, member: string): Promise<number | undefined> =>
      zsets.get(key)?.get(member),
  };

  const reddit = {
    submitCustomPost: async (opts: {
      title: string;
      entry?: string;
      postData?: Record<string, unknown>;
      subredditName?: string;
    }): Promise<{ id: string }> => {
      await Promise.resolve();
      postCounter += 1;
      const id = `t3_post_${postCounter}`;
      submittedPosts.push({ id, ...opts });
      return { id };
    },
  };

  const context = {
    subredditName: 'LastCastleDemo',
  };

  return {
    strings,
    stringWriteCounts,
    hashes,
    zsets,
    submittedPosts,
    reset,
    redis,
    reddit,
    context,
  };
});

vi.mock('@devvit/web/server', () => ({
  redis: fakeState.redis,
  reddit: fakeState.reddit,
  context: fakeState.context,
}));

import { getActiveDay, rollover } from '../core/day';
import { keys } from '../core/keys';
import { forms } from '../routes/forms';
import { menu } from '../routes/menu';
import { scheduler } from '../routes/scheduler';
import { triggers } from '../routes/triggers';

const ALICE_RAID: RaidSpec = {
  units: [
    { unit: 'necromancer', traits: [] },
    { unit: 'skeletonBrute', traits: ['shielded'] },
    { unit: 'imp', traits: ['swift'] },
  ],
};

const BOB_RAID: RaidSpec = {
  units: [
    { unit: 'ghost', traits: ['swift'] },
    { unit: 'wolfRider', traits: ['swift'] },
    { unit: 'goblin', traits: [] },
  ],
};

const CUSTOM_DEFAULT_RAID: RaidSpec = {
  units: [
    { unit: 'skeletonBrute', traits: [] },
    { unit: 'goblin', traits: ['swift'] },
  ],
};

const buildTestApp = () => {
  const app = new Hono();
  const internal = new Hono();
  internal.route('/menu', menu);
  internal.route('/form', forms);
  internal.route('/scheduler', scheduler);
  internal.route('/triggers', triggers);
  app.route('/internal', internal);
  return app;
};

describe('day lifecycle and rollover', () => {
  beforeEach(() => {
    fakeState.reset();
  });

  it('bootstraps Day 1 with BUILTIN_DEFAULT_RAID or valid config:defaultRaid and converges concurrently', async () => {
    await fakeState.redis.set(keys.defaultRaid(), JSON.stringify(CUSTOM_DEFAULT_RAID));

    const [first, second] = await Promise.all([getActiveDay(), getActiveDay()]);

    expect(first).toEqual(second);
    expect(first.day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(first.spec.raid).toEqual(CUSTOM_DEFAULT_RAID);
    expect('warlord' in first.spec).toBe(false);
    expect(fakeState.stringWriteCounts.get(keys.daySpec(first.day))).toBe(1);
  });

  it('falls back to BUILTIN_DEFAULT_RAID when config:defaultRaid is invalid', async () => {
    await fakeState.redis.set(keys.defaultRaid(), '{"units":[]}');

    const active = await getActiveDay();
    expect(active.spec.raid).toEqual(BUILTIN_DEFAULT_RAID);
  });

  it('creates exactly one post and one spec when rollover runs twice for the same target day', async () => {
    const day1 = '2026-12-04';
    const day1Spec = buildDailySpec({ day: day1, raid: BUILTIN_DEFAULT_RAID });
    await fakeState.redis.set(keys.dayCurrent(), day1);
    await fakeState.redis.set(keys.daySpec(day1), JSON.stringify(day1Spec));
    fakeState.stringWriteCounts.clear();

    const [resA, resB] = await Promise.all([rollover(), rollover()]);

    expect(resA.day).toBe('2026-12-05');
    expect(resB).toEqual(resA);
    expect(fakeState.submittedPosts).toHaveLength(1);
    expect(fakeState.stringWriteCounts.get(keys.daySpec('2026-12-05'))).toBe(1);

    // Also verify sequential re-run when target day spec already exists (e.g. retry before day:current updated or explicit targetDay).
    await rollover('2026-12-05');
    expect(fakeState.submittedPosts).toHaveLength(1);
    expect(fakeState.stringWriteCounts.get(keys.daySpec('2026-12-05'))).toBe(1);

    // Simulate retry when day:current was left on closing day after spec + post were already persisted.
    await fakeState.redis.set(keys.dayCurrent(), day1);
    const retried = await rollover();
    expect(retried).toEqual(resA);
    expect(fakeState.submittedPosts).toHaveLength(1);
    expect(fakeState.stringWriteCounts.get(keys.daySpec('2026-12-05'))).toBe(1);
    expect(await fakeState.redis.get(keys.dayCurrent())).toBe('2026-12-05');
  });

  it('selects Warlord, formats post title and postData, prevents back-to-back Warlord, and updates warlords:hall', async () => {
    const day1 = '2026-12-04';
    const day1Spec = buildDailySpec({ day: day1, raid: BUILTIN_DEFAULT_RAID });
    await fakeState.redis.set(keys.dayCurrent(), day1);
    await fakeState.redis.set(keys.daySpec(day1), JSON.stringify(day1Spec));

    await fakeState.redis.hSet(keys.user('t2_alice'), { username: 'alice' });
    await fakeState.redis.hSet(keys.user('t2_bob'), { username: 'bob' });
    await fakeState.redis.zAdd(
      keys.dayLeaderboard(day1),
      { member: 't2_alice', score: 25000 },
      { member: 't2_bob', score: 22000 }
    );
    await fakeState.redis.hSet(keys.dayRaids(day1), {
      t2_alice: JSON.stringify(ALICE_RAID),
      t2_bob: JSON.stringify(BOB_RAID),
    });

    // Rollover Day 1 -> Day 2: Alice wins
    const day2Active = await rollover();
    expect(day2Active.day).toBe('2026-12-05');
    expect(day2Active.spec.warlord).toEqual({
      userId: 't2_alice',
      username: 'alice',
      day: '2026-12-04',
    });
    expect(day2Active.spec.raid).toEqual(ALICE_RAID);
    expect(await fakeState.redis.hGet(keys.user('t2_alice'), 'lastWarlordDay')).toBe('2026-12-05');
    expect(await fakeState.redis.get(keys.dayPostId('2026-12-05'))).toBe('t3_post_1');
    expect(fakeState.submittedPosts[0]).toEqual({
      id: 't3_post_1',
      title: 'Day 2 — u/alice leads the horde',
      entry: 'default',
      postData: { day: '2026-12-05', seed: daySeed('2026-12-05') },
    });
    // Day 1 had no Warlord, so warlords:hall remains empty.
    expect(await fakeState.redis.zScore(keys.warlordsHall(), '2026-12-04')).toBeUndefined();

    // Day 2 activity: Alice's raid damages castles; Alice places #1 again, Bob #2.
    await fakeState.redis.hSet(keys.dayRaidStats('2026-12-05'), {
      runs: '4',
      hpDestroyed: '35',
      breached: '3',
      fallen: '1',
    });
    await fakeState.redis.zAdd(
      keys.dayLeaderboard('2026-12-05'),
      { member: 't2_alice', score: 26000 },
      { member: 't2_bob', score: 21000 }
    );
    await fakeState.redis.hSet(keys.dayRaids('2026-12-05'), {
      t2_alice: JSON.stringify(ALICE_RAID),
      t2_bob: JSON.stringify(BOB_RAID),
    });

    // Rollover Day 2 -> Day 3: Alice skipped (no back-to-back), Bob wins, Day 2 enters warlords:hall.
    const day3Active = await rollover();
    expect(day3Active.day).toBe('2026-12-06');
    expect(day3Active.spec.warlord).toEqual({
      userId: 't2_bob',
      username: 'bob',
      day: '2026-12-05',
    });
    expect(day3Active.spec.raid).toEqual(BOB_RAID);
    expect(await fakeState.redis.hGet(keys.user('t2_bob'), 'lastWarlordDay')).toBe('2026-12-06');
    expect(await fakeState.redis.zScore(keys.warlordsHall(), '2026-12-05')).toBe(875);
    expect(fakeState.submittedPosts[1]?.title).toBe('Day 3 — u/bob leads the horde');
  });

  it('uses fallback post title when nobody is eligible for Warlord', async () => {
    const day1 = '2026-12-04';
    const day1Spec = buildDailySpec({ day: day1, raid: BUILTIN_DEFAULT_RAID });
    await fakeState.redis.set(keys.dayCurrent(), day1);
    await fakeState.redis.set(keys.daySpec(day1), JSON.stringify(day1Spec));

    const day2Active = await rollover();
    expect('warlord' in day2Active.spec).toBe(false);
    expect(fakeState.submittedPosts[0]?.title).toBe('Day 2 — The horde returns');
  });
});

describe('internal lifecycle routes', () => {
  beforeEach(() => {
    fakeState.reset();
  });

  it('bootstraps and ensures today post on on-app-install without duplicating on post-create', async () => {
    const app = buildTestApp();

    const installRes = await app.request('/internal/triggers/on-app-install', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'AppInstall' }),
    });
    expect(installRes.status).toBe(200);
    expect(fakeState.submittedPosts).toHaveLength(1);

    const postCreateRes = await app.request('/internal/menu/post-create', {
      method: 'POST',
    });
    expect(postCreateRes.status).toBe(200);
    const postCreateBody: unknown = await postCreateRes.json();
    expect(postCreateBody).toEqual({
      navigateTo: 'https://reddit.com/r/LastCastleDemo/comments/t3_post_1',
    });
    expect(fakeState.submittedPosts).toHaveLength(1);
  });

  it('advances day via scheduler and mod menu advance-day', async () => {
    const app = buildTestApp();
    const day1 = '2026-12-04';
    await fakeState.redis.set(keys.dayCurrent(), day1);
    await fakeState.redis.set(
      keys.daySpec(day1),
      JSON.stringify(buildDailySpec({ day: day1, raid: BUILTIN_DEFAULT_RAID }))
    );

    const cronRes = await app.request('/internal/scheduler/rollover', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'daily-rollover', data: {} }),
    });
    expect(cronRes.status).toBe(200);
    expect(await fakeState.redis.get(keys.dayCurrent())).toBe('2026-12-05');

    const advanceRes = await app.request('/internal/menu/advance-day', {
      method: 'POST',
    });
    expect(advanceRes.status).toBe(200);
    const advanceBody: unknown = await advanceRes.json();
    expect(advanceBody).toEqual({
      navigateTo: 'https://reddit.com/r/LastCastleDemo/comments/t3_post_2',
    });
    expect(await fakeState.redis.get(keys.dayCurrent())).toBe('2026-12-06');
  });

  it('prefills defaultRaidForm and validates default-raid-submit', async () => {
    const app = buildTestApp();

    const menuRes = await app.request('/internal/menu/default-raid', {
      method: 'POST',
    });
    expect(menuRes.status).toBe(200);
    const menuJson: unknown = await menuRes.json();
    expect(menuJson).toMatchObject({
      showForm: {
        name: 'defaultRaidForm',
        form: {
          fields: [
            {
              name: 'raidJson',
              type: 'paragraph',
              defaultValue: JSON.stringify(BUILTIN_DEFAULT_RAID, null, 2),
            },
          ],
        },
      },
    });

    const badFormRes = await app.request('/internal/form/default-raid-submit', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ raidJson: '{"units":[]}' }),
    });
    expect(badFormRes.status).toBe(200);
    const badToast: unknown = await badFormRes.json();
    expect(badToast).toEqual({
      showToast: 'Invalid default raid: Raid must include at least 1 unit.',
    });
    expect(await fakeState.redis.get(keys.defaultRaid())).toBeUndefined();

    const goodFormRes = await app.request('/internal/form/default-raid-submit', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ raidJson: JSON.stringify(CUSTOM_DEFAULT_RAID) }),
    });
    expect(goodFormRes.status).toBe(200);
    const goodToast: unknown = await goodFormRes.json();
    expect(goodToast).toEqual({ showToast: 'Default raid saved.' });
    expect(await fakeState.redis.get(keys.defaultRaid())).toBe(JSON.stringify(CUSTOM_DEFAULT_RAID));
  });

  it('skips warlords:hall update when closing Warlord had 0 runs', async () => {
    const day2 = '2026-12-05';
    const day2Spec = buildDailySpec({
      day: day2,
      raid: ALICE_RAID,
      warlord: { userId: 't2_alice', username: 'alice', day: '2026-12-04' },
    });
    await fakeState.redis.set(keys.dayCurrent(), day2);
    await fakeState.redis.set(keys.daySpec(day2), JSON.stringify(day2Spec));
    await fakeState.redis.hSet(keys.dayRaidStats(day2), { runs: '0', hpDestroyed: '0' });

    await rollover();
    expect(await fakeState.redis.zScore(keys.warlordsHall(), day2)).toBeUndefined();
  });
});

describe('devvit.json configuration (B-01)', () => {
  it('declares required entrypoints, permissions, scheduler, menu items, form, and trigger', () => {
    const raw = readFileSync(resolve(process.cwd(), 'devvit.json'), 'utf8');
    const config: unknown = JSON.parse(raw);

    expect(config).toMatchObject({
      post: {
        dir: 'dist/client',
        entrypoints: {
          default: { inline: true, height: 'regular', entry: 'splash.html' },
          game: { entry: 'game.html' },
        },
      },
      permissions: {
        redis: true,
        reddit: {
          enable: true,
          asUser: ['SUBMIT_COMMENT'],
        },
      },
      scheduler: {
        tasks: {
          'daily-rollover': {
            endpoint: '/internal/scheduler/rollover',
            cron: '0 0 * * *',
          },
        },
      },
      menu: {
        items: [
          {
            label: 'LAST CASTLE: Advance to next day',
            location: 'subreddit',
            forUserType: 'moderator',
            endpoint: '/internal/menu/advance-day',
          },
          {
            label: 'LAST CASTLE: Set default raid',
            location: 'subreddit',
            forUserType: 'moderator',
            endpoint: '/internal/menu/default-raid',
          },
          {
            label: "LAST CASTLE: Create today's post",
            location: 'subreddit',
            forUserType: 'moderator',
            endpoint: '/internal/menu/post-create',
          },
        ],
      },
      forms: {
        defaultRaidForm: '/internal/form/default-raid-submit',
      },
      triggers: {
        onAppInstall: '/internal/triggers/on-app-install',
      },
    });
  });
});
