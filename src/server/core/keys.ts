// Redis key builders (PRD §4.6). Every Redis access goes through these.
import type { DayKey } from '../../shared/types';

export const keys = {
  dayCurrent: () => 'day:current',
  daySpec: (d: DayKey) => `day:${d}:spec`,
  dayPostId: (d: DayKey) => `day:${d}:postId`,
  dayLeaderboard: (d: DayKey) => `day:${d}:lb`,
  dayRanked: (d: DayKey) => `day:${d}:ranked`,
  dayRaids: (d: DayKey) => `day:${d}:raids`,
  dayRaidStats: (d: DayKey) => `day:${d}:raidStats`,
  run: (runId: string) => `run:${runId}`,
  warlordsHall: () => 'warlords:hall',
  user: (userId: string) => `user:${userId}`,
  defaultRaid: () => 'config:defaultRaid',
};
