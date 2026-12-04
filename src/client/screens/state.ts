// Shared expanded-view state: today's spec (loaded once), the current run and the last result.
import type { RunSubmitResponse, TodayResponse, UserSettings } from '../../shared/types';
import { initPreferences } from '../ui/preferences';
import { fetchToday, persistSettings } from './remote';

export type RunInfo = { runId: string; ranked: boolean; tutorial: boolean };

type State = {
  today: TodayResponse | null;
  run: RunInfo | null;
  lastResult: RunSubmitResponse | null;
};

const state: State = { today: null, run: null, lastResult: null };

export const loadToday = async (): Promise<TodayResponse> => {
  const today = await fetchToday();
  state.today = today;
  initPreferences(today.me.settings);
  return today;
};

/** Refreshes today's data after a failed start/submit so `rankedUsed` is not stale. Never throws. */
export const refreshToday = async (): Promise<void> => {
  try {
    await loadToday();
  } catch {
    // Keep the previous snapshot.
  }
};

export const getTodayState = (): TodayResponse | null => state.today;

export const getRun = (): RunInfo | null => state.run;

export const setRun = (run: RunInfo | null): void => {
  state.run = run;
};

export const getLastResult = (): RunSubmitResponse | null => state.lastResult;

/** Stores the verified result and mirrors what the server just recorded into `today.me`. */
export const recordResult = (response: RunSubmitResponse): void => {
  state.lastResult = response;
  const run = state.run;
  const today = state.today;
  if (run === null || today === null) return;
  const me: TodayResponse['me'] = { ...today.me };
  if (run.tutorial) me.tutorialDone = true;
  if (run.ranked) {
    me.rankedUsed = true;
    me.score = response.score;
    if (response.rank !== undefined) me.rank = response.rank;
  }
  state.today = { ...today, me };
};

export const updateSettings = async (settings: UserSettings): Promise<void> => {
  const today = state.today;
  if (today !== null) {
    state.today = { ...today, me: { ...today.me, settings } };
  }
  initPreferences(settings);
  await persistSettings(settings);
};
