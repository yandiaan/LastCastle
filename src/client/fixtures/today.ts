// Local-preview fixture. Screens use it only when the URL has `?fixture` (vite dev outside Reddit).
import { BUILTIN_DEFAULT_RAID, buildDailySpec } from '../../shared/daily';
import type { TodayResponse } from '../../shared/types';

const spec = buildDailySpec({
  day: '2026-12-08',
  raid: BUILTIN_DEFAULT_RAID,
  warlord: { userId: 't2_fixture', username: 'grimtactician', day: '2026-12-08' },
});

export const FIXTURE_TODAY: TodayResponse = {
  day: spec.day,
  dayIndex: spec.dayIndex,
  seed: spec.seed,
  heroes: spec.heroes,
  modifier: spec.modifier,
  waves: spec.waves,
  raid: spec.raid,
  warlord: { userId: 't2_fixture', username: 'grimtactician', day: spec.day },
  warlordStats: { runs: 41, hpDestroyed: 212, breached: 33, fallen: 6 },
  me: {
    username: 'castle_keeper',
    rankedUsed: false,
    tutorialDone: true,
    streak: 3,
    hasRaid: false,
    settings: { sound: true, reducedMotion: false },
  },
  top3: [
    { rank: 1, username: 'moatmaster', score: 20412 },
    { rank: 2, username: 'pyro_pete', score: 19876 },
    { rank: 3, username: 'knightshift', score: 18030 },
  ],
};

export const useFixture = (): boolean => new URLSearchParams(window.location.search).has('fixture');
