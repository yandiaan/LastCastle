// Data access for the expanded view: real API calls, or fakes under `?fixture` (local preview).
import {
  getLeaderboard,
  getToday,
  saveSettings,
  startRun,
  submitRun,
} from '../api';
import { FIXTURE_TODAY, useFixture } from '../fixtures/today';
import type {
  LeaderboardResponse,
  LeaderboardScope,
  RunStartResponse,
  RunSubmitRequest,
  RunSubmitResponse,
  TodayResponse,
  UserSettings,
} from '../../shared/types';
import { getNextRunMode } from './helpers';

const FIXTURE_DELAY_MS = 600;

const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });

const FIXTURE_TODAY_BOARD: LeaderboardResponse = {
  scope: 'today',
  entries: [
    { rank: 1, username: 'moatmaster', score: 20412 },
    { rank: 2, username: 'pyro_pete', score: 19876 },
    { rank: 3, username: 'knightshift', score: 18030 },
    { rank: 4, username: 'gatekeeper', score: 17555 },
    { rank: 5, username: 'ember_witch', score: 16200 },
  ],
};

const FIXTURE_WARLORD_BOARD: LeaderboardResponse = {
  scope: 'warlords',
  entries: [
    { rank: 1, day: '2026-12-07', username: 'grimtactician', avgHpDestroyed100: 1420, runs: 41 },
    { rank: 2, day: '2026-12-06', username: 'bonepicker', avgHpDestroyed100: 1180, runs: 37 },
  ],
};

export const fetchToday = async (): Promise<TodayResponse> => {
  if (useFixture()) {
    await wait(FIXTURE_DELAY_MS / 2);
    return structuredClone(FIXTURE_TODAY);
  }
  return getToday();
};

export const beginRun = async (today: TodayResponse): Promise<RunStartResponse> => {
  if (useFixture()) {
    const mode = getNextRunMode(today.me);
    return { runId: 'fixture-run', ranked: mode === 'ranked', tutorial: mode === 'tutorial' };
  }
  return startRun();
};

export const sendRun = async (
  body: RunSubmitRequest,
  ranked: boolean,
): Promise<RunSubmitResponse> => {
  if (useFixture()) {
    await wait(FIXTURE_DELAY_MS);
    const castleHp = 14;
    const goldRemaining = 37;
    const killedRaidCost = 18;
    const score = castleHp * 1000 + goldRemaining + killedRaidCost * 10;
    return {
      score,
      verified: true,
      ...(ranked ? { rank: 12 } : {}),
      result: {
        outcome: 'victory',
        castleHp,
        goldRemaining,
        killedRaidCost,
        hpLostWave8: 6,
        waveReached: 8,
        ticks: 9000,
        score,
      },
    };
  }
  return submitRun(body);
};

export const fetchLeaderboard = async (
  scope: LeaderboardScope,
  me: TodayResponse['me'],
): Promise<LeaderboardResponse> => {
  if (useFixture()) {
    await wait(FIXTURE_DELAY_MS / 2);
    if (scope === 'warlords') return FIXTURE_WARLORD_BOARD;
    const myScore = me.score;
    const myRank = me.rank;
    if (me.username !== undefined && myScore !== undefined && myRank !== undefined) {
      return { ...FIXTURE_TODAY_BOARD, me: { rank: myRank, username: me.username, score: myScore } };
    }
    return FIXTURE_TODAY_BOARD;
  }
  return getLeaderboard(scope, 10);
};

export const persistSettings = async (settings: UserSettings): Promise<void> => {
  if (useFixture()) return;
  await saveSettings(settings);
};
