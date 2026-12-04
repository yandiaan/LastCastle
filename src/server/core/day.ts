// Day lifecycle (B-06). The API reads the active day through here; rollover advances it.
import { redis } from '@devvit/web/server';
import { BUILTIN_DEFAULT_RAID, buildDailySpec, nextDay } from '../../shared/daily';
import type { DailySpec, DayKey, RaidSpec } from '../../shared/types';
import { parseDailySpec, parseRaidJson } from '../lifecycle/parse';
import { selectWarlord, type WarlordCandidate } from '../lifecycle/warlord';
import { keys } from './keys';
import { ensureDayPost } from './post';

export type ActiveDay = { day: DayKey; spec: DailySpec };

export const loadDefaultRaid = async (): Promise<RaidSpec> => {
  const raw = await redis.get(keys.defaultRaid());
  if (raw === undefined) {
    return BUILTIN_DEFAULT_RAID;
  }
  const parsed = parseRaidJson(raw);
  return parsed.raid ?? BUILTIN_DEFAULT_RAID;
};

const persistAndReadSpec = async (day: DayKey, candidate: DailySpec): Promise<DailySpec> => {
  const specKey = keys.daySpec(day);
  await redis.set(specKey, JSON.stringify(candidate), { nx: true });
  const raw = await redis.get(specKey);
  if (raw !== undefined) {
    const parsed = parseDailySpec(raw);
    if (parsed !== null) {
      return parsed;
    }
  }
  return candidate;
};

/** Returns the active day, bootstrapping Day 1 (default raid, no Warlord) when Redis is empty. */
export const getActiveDay = async (): Promise<ActiveDay> => {
  let day = await redis.get(keys.dayCurrent());
  if (day === undefined || day.length === 0) {
    const bootstrapDay = new Date().toISOString().slice(0, 10);
    const raid = await loadDefaultRaid();
    const candidateSpec = buildDailySpec({ day: bootstrapDay, raid });
    await redis.set(keys.daySpec(bootstrapDay), JSON.stringify(candidateSpec), { nx: true });
    await redis.set(keys.dayCurrent(), bootstrapDay, { nx: true });
    day = (await redis.get(keys.dayCurrent())) ?? bootstrapDay;
  }

  const rawSpec = await redis.get(keys.daySpec(day));
  if (rawSpec !== undefined) {
    const existing = parseDailySpec(rawSpec);
    if (existing !== null) {
      return { day, spec: existing };
    }
  }

  const raid = await loadDefaultRaid();
  const fallbackSpec = buildDailySpec({ day, raid });
  const spec = await persistAndReadSpec(day, fallbackSpec);
  return { day, spec };
};

const updateWarlordHall = async (closingDay: DayKey, closingSpec: DailySpec): Promise<void> => {
  if (closingSpec.warlord === undefined) {
    return;
  }
  const stats = await redis.hGetAll(keys.dayRaidStats(closingDay));
  const runs = Number(stats.runs ?? '0');
  const hpDestroyed = Number(stats.hpDestroyed ?? '0');
  if (Number.isFinite(runs) && runs > 0 && Number.isFinite(hpDestroyed)) {
    const score = Math.floor((hpDestroyed * 100) / runs);
    await redis.zAdd(keys.warlordsHall(), { member: closingDay, score });
  }
};

/** Closes the active day and opens the next one. Idempotent per target day. */
export const rollover = async (targetDay?: DayKey): Promise<ActiveDay> => {
  if (targetDay !== undefined) {
    const rawTarget = await redis.get(keys.daySpec(targetDay));
    const existingTarget = rawTarget !== undefined ? parseDailySpec(rawTarget) : null;
    if (existingTarget !== null) {
      await ensureDayPost(existingTarget);
      const current = await redis.get(keys.dayCurrent());
      if (current === undefined || current < targetDay) {
        await redis.set(keys.dayCurrent(), targetDay);
      }
      return { day: targetDay, spec: existingTarget };
    }
  }

  const closing = await getActiveDay();
  const d = closing.day;
  const n = targetDay ?? nextDay(d);

  const rawExisting = await redis.get(keys.daySpec(n));
  const existingSpec = rawExisting !== undefined ? parseDailySpec(rawExisting) : null;
  if (existingSpec !== null) {
    await ensureDayPost(existingSpec);
    await redis.set(keys.dayCurrent(), n);
    return { day: n, spec: existingSpec };
  }

  const lbEntries = await redis.zRange(keys.dayLeaderboard(d), 0, -1, {
    by: 'rank',
    reverse: true,
  });
  const raidsByUser = await redis.hGetAll(keys.dayRaids(d));

  const candidates: WarlordCandidate[] = [];
  for (const entry of lbEntries) {
    const userId = entry.member;
    const rawRaid = raidsByUser[userId];
    if (rawRaid === undefined) {
      candidates.push({ userId, username: userId });
      continue;
    }
    const userHash = await redis.hGetAll(keys.user(userId));
    const username =
      userHash.username !== undefined && userHash.username.length > 0
        ? userHash.username
        : userId;
    candidates.push({
      userId,
      username,
      ...(userHash.lastWarlordDay !== undefined
        ? { lastWarlordDay: userHash.lastWarlordDay }
        : {}),
      raid: rawRaid,
    });
  }

  const chosen = selectWarlord(d, candidates);
  const raid = chosen !== null ? chosen.raid : await loadDefaultRaid();
  const candidateSpec = buildDailySpec({
    day: n,
    raid,
    ...(chosen !== null ? { warlord: chosen.warlord } : {}),
  });

  const persistedSpec = await persistAndReadSpec(n, candidateSpec);
  if (persistedSpec.warlord !== undefined) {
    await redis.hSet(keys.user(persistedSpec.warlord.userId), { lastWarlordDay: n });
  }

  await ensureDayPost(persistedSpec);
  await updateWarlordHall(d, closing.spec);
  await redis.set(keys.dayCurrent(), n);

  return { day: n, spec: persistedSpec };
};
