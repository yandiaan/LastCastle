// Route handlers for client API endpoints under /api/* (PRD §4.5, §4.6).
import { randomUUID } from 'node:crypto';
import { context, reddit, redis } from '@devvit/web/server';
import type { Context } from 'hono';
import { validateRaid } from '../../shared/daily';
import { replay } from '../../shared/sim';
import type {
  ApiError,
  DailySpec,
  DayKey,
  LeaderboardEntry,
  LeaderboardResponse,
  RaidMineResponse,
  RaidSaveResponse,
  RaidStats,
  RunResult,
  RunStartResponse,
  RunSubmitResponse,
  TodayResponse,
  UserSettings,
  WarlordHallEntry,
} from '../../shared/types';
import { getActiveDay } from '../core/day';
import { keys } from '../core/keys';
import { computeStreak, decodeScore, encodeScore } from './score';
import {
  parseDailySpecJson,
  parseLeaderboardQuery,
  parseNonNegInt,
  parseRaidBody,
  parseRunStartBody,
  parseRunSubmitEnvelope,
  parseSettingsBody,
  parseStoredRaidJson,
  parseWarlordUsernameFromSpecJson,
  validateInputLog,
} from './validate';

const RUN_EXPIRE_SECONDS = 48 * 60 * 60;

const DEFAULT_SETTINGS: UserSettings = {
  sound: true,
  reducedMotion: false,
};

type ErrorStatus = 400 | 401 | 403 | 404 | 409 | 422 | 500 | 503;

export const jsonError = (c: Context, status: ErrorStatus, message: string) =>
  c.json<ApiError>({ status: 'error', message }, status);

const readJsonBody = async (
  c: Context
): Promise<{ ok: true; value: unknown } | { ok: false }> => {
  try {
    const value: unknown = await c.req.json();
    return { ok: true, value };
  } catch {
    return { ok: false };
  }
};

const safeGetCurrentUsername = async (): Promise<string | undefined> => {
  if (!context.userId) {
    return undefined;
  }
  try {
    const name = await reddit.getCurrentUsername();
    return name !== undefined && name.length > 0 ? name : undefined;
  } catch {
    return undefined;
  }
};

const parseUserSettings = (userHash: Record<string, string>): UserSettings => ({
  sound: userHash.sound !== '0',
  reducedMotion: userHash.reducedMotion === '1',
});

const parseRaidStatsHash = (statsHash: Record<string, string>): RaidStats => ({
  runs: parseNonNegInt(statsHash.runs),
  hpDestroyed: parseNonNegInt(statsHash.hpDestroyed),
  breached: parseNonNegInt(statsHash.breached),
  fallen: parseNonNegInt(statsHash.fallen),
});

const getDescendingRank = async (lbKey: string, userId: string): Promise<number | undefined> => {
  const [ascRank, card] = await Promise.all([
    redis.zRank(lbKey, userId),
    redis.zCard(lbKey),
  ]);
  if (ascRank === undefined) {
    return undefined;
  }
  return Math.max(1, card - ascRank);
};

const hydrateLeaderboardEntries = async (
  rawEntries: readonly { member: string; score: number }[]
): Promise<LeaderboardEntry[]> =>
  Promise.all(
    rawEntries.map(async (entry, idx) => {
      const storedName = await redis.hGet(keys.user(entry.member), 'username');
      return {
        rank: idx + 1,
        username: storedName !== undefined && storedName.length > 0 ? storedName : entry.member,
        score: decodeScore(entry.score),
      };
    })
  );

const resolveRunSpec = async (
  runDay: DayKey,
  activeDay: DayKey,
  activeSpec: DailySpec
): Promise<DailySpec> => {
  if (runDay === activeDay) {
    return activeSpec;
  }
  const storedRaw = await redis.get(keys.daySpec(runDay));
  const parsed = parseDailySpecJson(storedRaw);
  return parsed ?? activeSpec;
};

// ---------------------------------------------------------------------------
// GET /api/today
// ---------------------------------------------------------------------------

export const handleGetToday = async (c: Context) => {
  const { day, spec } = await getActiveDay();
  const lbKey = keys.dayLeaderboard(day);
  const userId = context.userId;

  const [rawTop3, warlordStatsHash] = await Promise.all([
    redis.zRange(lbKey, 0, 2, { by: 'rank', reverse: true }),
    spec.warlord !== undefined ? redis.hGetAll(keys.dayRaidStats(day)) : Promise.resolve(undefined),
  ]);

  const top3 = await hydrateLeaderboardEntries(rawTop3);
  const warlordStats =
    warlordStatsHash !== undefined ? parseRaidStatsHash(warlordStatsHash) : undefined;

  if (!userId) {
    const response: TodayResponse = {
      day: spec.day,
      dayIndex: spec.dayIndex,
      seed: spec.seed,
      heroes: spec.heroes,
      modifier: spec.modifier,
      waves: spec.waves,
      raid: spec.raid,
      ...(spec.warlord !== undefined ? { warlord: spec.warlord } : {}),
      ...(warlordStats !== undefined ? { warlordStats } : {}),
      me: {
        rankedUsed: false,
        tutorialDone: false,
        streak: 0,
        hasRaid: false,
        settings: { ...DEFAULT_SETTINGS },
      },
      top3,
    };
    return c.json<TodayResponse>(response, 200);
  }

  const [currentUsername, userHash, rankedRunId, myEncodedScore, myRaidJson] = await Promise.all([
    safeGetCurrentUsername(),
    redis.hGetAll(keys.user(userId)),
    redis.hGet(keys.dayRanked(day), userId),
    redis.zScore(lbKey, userId),
    redis.hGet(keys.dayRaids(day), userId),
  ]);

  const storedUsername =
    userHash.username !== undefined && userHash.username.length > 0
      ? userHash.username
      : undefined;
  const username = currentUsername ?? storedUsername;

  let myScore: number | undefined;
  let myRank: number | undefined;
  if (myEncodedScore !== undefined) {
    myScore = decodeScore(myEncodedScore);
    const inTopIdx = rawTop3.findIndex((item) => item.member === userId);
    if (inTopIdx >= 0) {
      myRank = inTopIdx + 1;
    } else {
      myRank = await getDescendingRank(lbKey, userId);
    }
  }

  const response: TodayResponse = {
    day: spec.day,
    dayIndex: spec.dayIndex,
    seed: spec.seed,
    heroes: spec.heroes,
    modifier: spec.modifier,
    waves: spec.waves,
    raid: spec.raid,
    ...(spec.warlord !== undefined ? { warlord: spec.warlord } : {}),
    ...(warlordStats !== undefined ? { warlordStats } : {}),
    me: {
      ...(username !== undefined ? { username } : {}),
      rankedUsed: rankedRunId !== undefined && rankedRunId.length > 0,
      ...(myScore !== undefined ? { score: myScore } : {}),
      ...(myRank !== undefined ? { rank: myRank } : {}),
      tutorialDone: userHash.tutorialDone === '1',
      streak: parseNonNegInt(userHash.streak),
      hasRaid: myRaidJson !== undefined && myRaidJson.length > 0,
      settings: parseUserSettings(userHash),
    },
    top3,
  };

  return c.json<TodayResponse>(response, 200);
};

// ---------------------------------------------------------------------------
// POST /api/run/start
// ---------------------------------------------------------------------------

export const handlePostRunStart = async (c: Context) => {
  const rawBody = await readJsonBody(c);
  if (!rawBody.ok) {
    return jsonError(c, 400, 'Invalid JSON body');
  }
  const parsed = parseRunStartBody(rawBody.value);
  if (!parsed.ok) {
    return jsonError(c, 400, parsed.error);
  }

  const { day } = await getActiveDay();
  const runId = randomUUID();
  const userId = context.userId;

  let tutorial = false;
  let ranked = false;

  if (userId) {
    const [userHash, currentUsername] = await Promise.all([
      redis.hGetAll(keys.user(userId)),
      safeGetCurrentUsername(),
    ]);

    tutorial = userHash.tutorialDone !== '1';

    if (!tutorial) {
      const lockResult = await redis.hSetNX(keys.dayRanked(day), userId, runId);
      ranked = lockResult === 1;

      if (ranked) {
        const prevStreak = parseNonNegInt(userHash.streak);
        const nextStreak = computeStreak(prevStreak, userHash.lastDay, day);
        const storedUsername =
          userHash.username !== undefined && userHash.username.length > 0
            ? userHash.username
            : undefined;
        const resolvedUsername = currentUsername ?? storedUsername;

        await redis.hSet(keys.user(userId), {
          streak: String(nextStreak),
          lastDay: day,
          ...(resolvedUsername !== undefined ? { username: resolvedUsername } : {}),
        });
      }
    }
  }

  const runKey = keys.run(runId);
  await redis.hSet(runKey, {
    userId: userId ?? '',
    day,
    ranked: ranked ? '1' : '0',
    tutorial: tutorial ? '1' : '0',
    startedAt: String(Date.now()),
  });
  await redis.expire(runKey, RUN_EXPIRE_SECONDS);

  return c.json<RunStartResponse>({ runId, ranked, tutorial }, 200);
};

// ---------------------------------------------------------------------------
// POST /api/run/submit
// ---------------------------------------------------------------------------

export const handlePostRunSubmit = async (c: Context) => {
  const rawBody = await readJsonBody(c);
  if (!rawBody.ok) {
    return jsonError(c, 400, 'Invalid JSON body');
  }

  const envelopeResult = parseRunSubmitEnvelope(rawBody.value);
  if (!envelopeResult.ok) {
    return jsonError(c, 400, envelopeResult.error);
  }

  const { runId, log: rawLog } = envelopeResult.value;
  const runKey = keys.run(runId);
  const runHash = await redis.hGetAll(runKey);

  if (!runHash.day) {
    return jsonError(c, 404, 'Run not found');
  }

  const runUserId = runHash.userId ?? '';
  const callerUserId = context.userId ?? '';

  if (runUserId.length > 0 && callerUserId.length === 0) {
    return jsonError(c, 401, 'Login required');
  }
  if (runUserId !== callerUserId) {
    return jsonError(c, 403, 'Run does not belong to caller');
  }
  if (runHash.submitted === '1') {
    return jsonError(c, 409, 'Run already submitted');
  }

  const { day: activeDay, spec: activeSpec } = await getActiveDay();
  const spec = await resolveRunSpec(runHash.day, activeDay, activeSpec);

  const logResult = validateInputLog(rawLog, spec.heroes);
  if (!logResult.ok) {
    return jsonError(c, 400, logResult.error);
  }

  const isTutorial = runHash.tutorial === '1';
  const isRanked = runHash.ranked === '1';

  let result: RunResult;
  try {
    result = replay({ ...spec, isTutorial }, logResult.value);
  } catch {
    return jsonError(c, 422, 'Run could not be verified');
  }

  const claimed = await redis.hSetNX(runKey, 'submitted', '1');
  if (claimed !== 1) {
    return jsonError(c, 409, 'Run already submitted');
  }

  await redis.hSet(runKey, {
    score: String(result.score),
    castleHp: String(result.castleHp),
    outcome: result.outcome,
    waveReached: String(result.waveReached),
  });

  if (isTutorial) {
    if (runUserId.length > 0) {
      await redis.hSet(keys.user(runUserId), { tutorialDone: '1' });
    }
    return c.json<RunSubmitResponse>(
      {
        score: result.score,
        verified: true,
        result,
      },
      200
    );
  }

  if (isRanked && runUserId.length > 0) {
    const runDay = runHash.day;
    const raidStatsKey = keys.dayRaidStats(runDay);
    const lbKey = keys.dayLeaderboard(runDay);

    const seq = await redis.hIncrBy(raidStatsKey, 'submitSeq', 1);
    const encodedScore = encodeScore(result.score, seq);
    await redis.zAdd(lbKey, { member: runUserId, score: encodedScore });

    await redis.hIncrBy(raidStatsKey, 'runs', 1);
    await redis.hIncrBy(raidStatsKey, 'hpDestroyed', result.hpLostWave8);
    if (result.hpLostWave8 >= 1) {
      await redis.hIncrBy(raidStatsKey, 'breached', 1);
    }
    if (result.castleHp === 0 && result.waveReached === 8) {
      await redis.hIncrBy(raidStatsKey, 'fallen', 1);
    }

    const rank = (await getDescendingRank(lbKey, runUserId)) ?? 1;

    return c.json<RunSubmitResponse>(
      {
        score: result.score,
        rank,
        verified: true,
        result,
      },
      200
    );
  }

  return c.json<RunSubmitResponse>(
    {
      score: result.score,
      verified: true,
      result,
    },
    200
  );
};

// ---------------------------------------------------------------------------
// GET /api/leaderboard
// ---------------------------------------------------------------------------

export const handleGetLeaderboard = async (c: Context) => {
  const queryResult = parseLeaderboardQuery(c.req.query('scope'), c.req.query('limit'));
  if (!queryResult.ok) {
    return jsonError(c, 400, queryResult.error);
  }

  const { scope, limit } = queryResult.value;

  if (scope === 'today') {
    const { day } = await getActiveDay();
    const lbKey = keys.dayLeaderboard(day);
    const rawEntries = await redis.zRange(lbKey, 0, limit - 1, { by: 'rank', reverse: true });
    const entries = await hydrateLeaderboardEntries(rawEntries);

    let me: LeaderboardEntry | undefined;
    const userId = context.userId;
    if (userId) {
      const inTopIdx = rawEntries.findIndex((item) => item.member === userId);
      if (inTopIdx >= 0) {
        me = entries[inTopIdx];
      } else {
        const myEncoded = await redis.zScore(lbKey, userId);
        if (myEncoded !== undefined) {
          const [myRank, storedName, currentName] = await Promise.all([
            getDescendingRank(lbKey, userId),
            redis.hGet(keys.user(userId), 'username'),
            safeGetCurrentUsername(),
          ]);
          const username =
            currentName ??
            (storedName !== undefined && storedName.length > 0 ? storedName : userId);
          me = {
            rank: myRank ?? 1,
            username,
            score: decodeScore(myEncoded),
          };
        }
      }
    }

    const response: LeaderboardResponse = {
      scope: 'today',
      entries,
      ...(me !== undefined ? { me } : {}),
    };
    return c.json<LeaderboardResponse>(response, 200);
  }

  const rawHall = await redis.zRange(keys.warlordsHall(), 0, limit - 1, {
    by: 'rank',
    reverse: true,
  });

  const entries: WarlordHallEntry[] = await Promise.all(
    rawHall.map(async (item, idx) => {
      const hallDay = item.member;
      const [specJson, runsStr] = await Promise.all([
        redis.get(keys.daySpec(hallDay)),
        redis.hGet(keys.dayRaidStats(hallDay), 'runs'),
      ]);
      return {
        rank: idx + 1,
        day: hallDay,
        username: parseWarlordUsernameFromSpecJson(specJson),
        avgHpDestroyed100: Math.round(item.score),
        runs: parseNonNegInt(runsStr),
      };
    })
  );

  return c.json<LeaderboardResponse>({ scope: 'warlords', entries }, 200);
};

// ---------------------------------------------------------------------------
// GET /api/raid/mine & POST /api/raid
// ---------------------------------------------------------------------------

export const handleGetRaidMine = async (c: Context) => {
  const userId = context.userId;
  if (!userId) {
    return c.json<RaidMineResponse>({ raid: null }, 200);
  }

  const { day } = await getActiveDay();
  const raw = await redis.hGet(keys.dayRaids(day), userId);
  const raid = parseStoredRaidJson(raw);
  return c.json<RaidMineResponse>({ raid }, 200);
};

export const handlePostRaid = async (c: Context) => {
  const userId = context.userId;
  if (!userId) {
    return jsonError(c, 401, 'Login required');
  }

  const rawBody = await readJsonBody(c);
  if (!rawBody.ok) {
    return jsonError(c, 400, 'Invalid JSON body');
  }

  const parsed = parseRaidBody(rawBody.value);
  if (!parsed.ok) {
    if (parsed.kind === 'malformed') {
      return jsonError(c, 400, parsed.message);
    }
    return c.json<RaidSaveResponse>({ ok: false, errors: parsed.errors }, 200);
  }

  const errors = validateRaid(parsed.value);
  if (errors.length > 0) {
    return c.json<RaidSaveResponse>({ ok: false, errors }, 200);
  }

  const { day } = await getActiveDay();
  await redis.hSet(keys.dayRaids(day), {
    [userId]: JSON.stringify(parsed.value),
  });

  return c.json<RaidSaveResponse>({ ok: true }, 200);
};

// ---------------------------------------------------------------------------
// POST /api/settings
// ---------------------------------------------------------------------------

export const handlePostSettings = async (c: Context) => {
  const userId = context.userId;
  if (!userId) {
    return jsonError(c, 401, 'Login required');
  }

  const rawBody = await readJsonBody(c);
  if (!rawBody.ok) {
    return jsonError(c, 400, 'Invalid JSON body');
  }

  const parsed = parseSettingsBody(rawBody.value);
  if (!parsed.ok) {
    return jsonError(c, 400, parsed.error);
  }

  await redis.hSet(keys.user(userId), {
    sound: parsed.value.sound ? '1' : '0',
    reducedMotion: parsed.value.reducedMotion ? '1' : '0',
  });

  return c.json<{ ok: true }>({ ok: true }, 200);
};
