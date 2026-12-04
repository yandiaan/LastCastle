import { reddit, redis } from '@devvit/web/server';
import type { DailySpec, DayKey, PostData } from '../../shared/types';
import { keys } from './keys';

const inFlightPosts = new Map<DayKey, Promise<string>>();

export const formatDayPostTitle = (spec: DailySpec): string => {
  if (spec.warlord !== undefined) {
    const rawName = spec.warlord.username;
    const username = rawName.startsWith('u/') ? rawName.slice(2) : rawName;
    return `Day ${spec.dayIndex} — u/${username} leads the horde`;
  }
  return `Day ${spec.dayIndex} — The horde returns`;
};

export const createDayPost = async (spec: DailySpec) => {
  const postData: PostData = { day: spec.day, seed: spec.seed };
  return await reddit.submitCustomPost({
    title: formatDayPostTitle(spec),
    postData,
    entry: 'default',
  });
};

export const ensureDayPost = async (spec: DailySpec): Promise<string> => {
  const postKey = keys.dayPostId(spec.day);
  const existing = await redis.get(postKey);
  if (existing !== undefined && existing.length > 0) {
    return existing;
  }

  const pending = inFlightPosts.get(spec.day);
  if (pending !== undefined) {
    return await pending;
  }

  const createPromise = (async (): Promise<string> => {
    const doubleCheck = await redis.get(postKey);
    if (doubleCheck !== undefined && doubleCheck.length > 0) {
      return doubleCheck;
    }
    const post = await createDayPost(spec);
    await redis.set(postKey, post.id, { nx: true });
    return (await redis.get(postKey)) ?? post.id;
  })();

  inFlightPosts.set(spec.day, createPromise);
  try {
    return await createPromise;
  } finally {
    inFlightPosts.delete(spec.day);
  }
};
