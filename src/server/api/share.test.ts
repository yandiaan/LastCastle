import { beforeEach, describe, expect, it, vi } from 'vitest';
import { formatShareText } from '../../shared/share';
import { keys } from '../core/keys';

const fake = vi.hoisted(() => {
  const strings = new Map<string, string>();
  const hashes = new Map<string, Map<string, string>>();
  const zsets = new Map<string, Map<string, number>>();
  const state: { userId: string | undefined; postId: string | undefined } = {
    userId: 't2_alice',
    postId: 't3_ctx',
  };
  const submitComment = vi.fn(async (opts: { id: string; text: string; runAs: string }) => ({
    url: `https://www.reddit.com/r/lc/comments/abc/x/c_${opts.id}/`,
  }));

  const hash = (key: string) => {
    let map = hashes.get(key);
    if (!map) {
      map = new Map<string, string>();
      hashes.set(key, map);
    }
    return map;
  };

  const redis = {
    get: async (key: string) => strings.get(key),
    hGet: async (key: string, field: string) => hashes.get(key)?.get(field),
    hGetAll: async (key: string) => Object.fromEntries(hashes.get(key) ?? []),
    hSet: async (key: string, values: Record<string, string>) => {
      const map = hash(key);
      for (const [f, v] of Object.entries(values)) map.set(f, v);
      return 0;
    },
    hSetNX: async (key: string, field: string, value: string) => {
      const map = hash(key);
      if (map.has(field)) return 0;
      map.set(field, value);
      return 1;
    },
    hDel: async (key: string, fields: string[]) => {
      for (const f of fields) hashes.get(key)?.delete(f);
      return fields.length;
    },
    zCard: async (key: string) => zsets.get(key)?.size ?? 0,
    zRank: async (key: string, member: string) => {
      const sorted = [...(zsets.get(key) ?? [])].sort((a, b) => a[1] - b[1]);
      const idx = sorted.findIndex(([m]) => m === member);
      return idx >= 0 ? idx : undefined;
    },
  };

  const reset = () => {
    strings.clear();
    hashes.clear();
    zsets.clear();
    submitComment.mockClear();
    state.userId = 't2_alice';
    state.postId = 't3_ctx';
  };

  return { strings, hashes, zsets, state, redis, submitComment, reset };
});

vi.mock('@devvit/web/server', () => ({
  redis: fake.redis,
  reddit: { submitComment: fake.submitComment },
  context: {
    get userId() {
      return fake.state.userId;
    },
    get postId() {
      return fake.state.postId;
    },
  },
}));

import { api } from '../routes/api';

const DAY = '2026-12-04';

const share = (runId: string) =>
  api.request('/share', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ runId }),
  });

const seedRun = async (extra: Record<string, string> = {}) => {
  await fake.redis.hSet(keys.run('r1'), {
    userId: 't2_alice',
    day: DAY,
    ranked: '1',
    submitted: '1',
    outcome: 'victory',
    castleHp: '18',
    score: '48210',
    ...extra,
  });
};

describe('formatShareText', () => {
  const base = { dayIndex: 13, warlord: 'xyz', outcome: 'victory', castleHp: 18, score: 48210, rank: 4 } as const;

  it('matches the PRD template for a ranked victory', () => {
    expect(formatShareText(base)).toBe(
      "🏰 LAST CASTLE · Day 13\nSurvived u/xyz's raid · ❤️❤️❤️🖤 18/20 HP\nScore 48,210 · Rank #4"
    );
  });

  it('handles defeat, no warlord and unranked', () => {
    const text = formatShareText({ dayIndex: 2, outcome: 'defeat', castleHp: 0, score: 950 });
    expect(text).toBe("🏰 LAST CASTLE · Day 2\nFell to the horde's raid · 🖤🖤🖤🖤 0/20 HP\nScore 950");
  });

  it('strips a leading u/ from the warlord name', () => {
    expect(formatShareText({ ...base, warlord: 'u/xyz' })).toContain("u/xyz's raid");
  });

  it('fills one heart per 5 HP, rounding up', () => {
    const hearts = (hp: number) => formatShareText({ ...base, castleHp: hp }).split('\n')[1] ?? '';
    expect(hearts(20)).toContain('❤️❤️❤️❤️ 20/20');
    expect(hearts(18)).toContain('❤️❤️❤️🖤 18/20');
    expect(hearts(17)).toContain('❤️❤️❤️🖤 17/20');
    expect(hearts(15)).toContain('❤️❤️❤️🖤 15/20');
    expect(hearts(1)).toContain('❤️🖤🖤🖤 1/20');
    expect(hearts(0)).toContain('🖤🖤🖤🖤 0/20');
  });

  it('uses thousands separators', () => {
    expect(formatShareText({ ...base, score: 1234567 })).toContain('Score 1,234,567');
    expect(formatShareText({ ...base, score: 999 })).toContain('Score 999 ');
  });
});

describe('POST /api/share', () => {
  beforeEach(() => {
    fake.reset();
    fake.strings.set(keys.dayPostId(DAY), 't3_day');
    fake.strings.set(
      keys.daySpec(DAY),
      JSON.stringify({ day: DAY, dayIndex: 13, warlord: { userId: 't2_w', username: 'xyz', day: DAY } })
    );
    fake.zsets.set(
      keys.dayLeaderboard(DAY),
      new Map([
        ['t2_bob', 1],
        ['t2_alice', 5],
        ['t2_cy', 9],
      ])
    );
  });

  it('posts once as the user and returns the stored URL on repeat', async () => {
    await seedRun();
    const first = await share('r1');
    const second = await share('r1');
    expect(first.status).toBe(200);
    const url = (await first.json()).commentUrl;
    expect(url).toContain('c_t3_day');
    expect((await second.json()).commentUrl).toBe(url);
    expect(fake.submitComment).toHaveBeenCalledTimes(1);
    expect(fake.submitComment).toHaveBeenCalledWith({
      id: 't3_day',
      runAs: 'USER',
      text: "🏰 LAST CASTLE · Day 13\nSurvived u/xyz's raid · ❤️❤️❤️🖤 18/20 HP\nScore 48,210 · Rank #2",
    });
    expect(await fake.redis.hGet(keys.run('r1'), 'shared')).toBe('1');
  });

  it('posts once for concurrent requests', async () => {
    await seedRun();
    const [a, b] = await Promise.all([share('r1'), share('r1')]);
    expect([a.status, b.status]).toContain(200);
    expect(fake.submitComment).toHaveBeenCalledTimes(1);
  });

  it('omits rank for unranked runs', async () => {
    await seedRun({ ranked: '0' });
    await share('r1');
    expect(fake.submitComment.mock.calls[0]?.[0].text).toMatch(/Score 48,210$/);
  });

  it('rejects logged-out, foreign, unknown and unsubmitted runs', async () => {
    await seedRun({ submitted: '0' });
    expect((await share('r1')).status).toBe(409);
    expect((await share('nope')).status).toBe(404);
    await fake.redis.hSet(keys.run('r1'), { submitted: '1', userId: 't2_eve' });
    expect((await share('r1')).status).toBe(403);
    fake.state.userId = undefined;
    expect((await share('r1')).status).toBe(401);
    expect(fake.submitComment).not.toHaveBeenCalled();
  });

  it('releases the claim when posting fails so the player can retry', async () => {
    await seedRun();
    fake.submitComment.mockRejectedValueOnce(new Error('boom'));
    expect((await share('r1')).status).toBe(503);
    expect((await share('r1')).status).toBe(200);
    expect(fake.submitComment).toHaveBeenCalledTimes(2);
  });
});
