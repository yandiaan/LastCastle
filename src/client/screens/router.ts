// Expanded-view state machine: loading -> briefing -> siege -> submitting -> result
// -> (raid editor | leaderboard | briefing for practice). In-app back only, no browser history.
import { ApiRequestError } from '../api';
import { runSiege } from '../game/bridge';
import { h, toast } from '../ui/dom';
import { createBriefingScreen } from './briefing';
import { buildSimConfig } from './helpers';
import { createLeaderboardScreen } from './leaderboard';
import { createErrorScreen, createLoadingScreen, createSubmittingScreen } from './panels';
import { beginRun, sendRun } from './remote';
import { createResultScreen } from './result';
import { createRaidEditorScreen } from './raid';
import { createShareControl, formatSharePreview } from '../share';
import {
  getLastResult,
  getRun,
  getTodayState,
  loadToday,
  recordResult,
  refreshToday,
  setRun,
} from './state';

export type Route =
  | { name: 'loading' }
  | { name: 'briefing' }
  | { name: 'siege' }
  | { name: 'submitting' }
  | { name: 'result' }
  | { name: 'raid' }
  | { name: 'leaderboard'; from: 'briefing' | 'result' }
  | { name: 'error'; message: string; backLabel: string; back: Route };

const errorMessage = (error: unknown): string => {
  if (error instanceof ApiRequestError) return error.message;
  if (error instanceof Error) return error.message;
  return 'Something went wrong';
};

export const createRouter = (mount: HTMLElement): { start: () => void } => {
  let current: Route = { name: 'loading' };
  // Bumped on every navigation so a stale async step (e.g. a slow submit) cannot overwrite a newer screen.
  let navId = 0;

  const show = (screen: HTMLElement): void => {
    mount.replaceChildren(screen);
    window.scrollTo(0, 0);
  };

  const fail = (message: string, back: Route, backLabel = 'Back'): void => {
    go({ name: 'error', message, backLabel, back });
  };

  const startSiege = async (id: number): Promise<void> => {
    const today = getTodayState();
    if (today === null) {
      go({ name: 'loading' });
      return;
    }
    const siegeRoot = h('div', { className: 'lc-siege-root' });
    show(siegeRoot);
    try {
      const run = getRun();
      if (run === null) return;
      const outcome = await runSiege({ root: siegeRoot, config: buildSimConfig(today, run.tutorial) });
      if (id !== navId) return;
      go({ name: 'submitting' });
      const response = await sendRun(
        { runId: run.runId, log: outcome.log, clientScore: outcome.clientScore },
        run.ranked,
      );
      if (navId !== id + 1) return;
      recordResult(response);
      go({ name: 'result' });
    } catch (error) {
      await refreshToday();
      fail(errorMessage(error), { name: 'briefing' });
    }
  };

  const beginSiege = async (): Promise<void> => {
    const today = getTodayState();
    if (today === null) return;
    try {
      setRun(await beginRun(today));
    } catch (error) {
      await refreshToday();
      fail(errorMessage(error), { name: 'briefing' });
      return;
    }
    go({ name: 'siege' });
  };

  function go(route: Route): void {
    current = route;
    const id = ++navId;
    const today = getTodayState();

    switch (route.name) {
      case 'loading': {
        show(createLoadingScreen());
        loadToday().then(
          () => {
            if (id === navId) go({ name: 'briefing' });
          },
          (error: unknown) => {
            if (id !== navId) return;
            fail(errorMessage(error), { name: 'loading' }, 'Retry');
          },
        );
        return;
      }
      case 'briefing': {
        if (today === null) return go({ name: 'loading' });
        show(
          createBriefingScreen({
            today,
            onStart: () => void beginSiege(),
            onLeaderboard: () => go({ name: 'leaderboard', from: 'briefing' }),
          }),
        );
        return;
      }
      case 'siege': {
        void startSiege(id);
        return;
      }
      case 'submitting': {
        show(createSubmittingScreen());
        return;
      }
      case 'result': {
        const response = getLastResult();
        const run = getRun();
        if (today === null || response === null || run === null) return go({ name: 'briefing' });
        let shareEl: HTMLElement | null = null;
        const canShare = today.me.username !== undefined && response.verified;
        const screen = createResultScreen({
          today,
          response,
          ranked: run.ranked,
          onForgeRaid: () => go({ name: 'raid' }),
          onLeaderboard: () => go({ name: 'leaderboard', from: 'result' }),
          onPracticeAgain: () => go({ name: 'briefing' }),
          ...(canShare
            ? {
                onShare: () => {
                  if (shareEl !== null) return;
                  const { result } = response;
                  shareEl = createShareControl({
                    runId: run.runId,
                    previewText: formatSharePreview({
                      dayIndex: today.dayIndex,
                      ...(today.warlord !== undefined ? { warlord: today.warlord.username } : {}),
                      outcome: result.outcome,
                      castleHp: result.castleHp,
                      score: response.score,
                      ...(response.rank !== undefined ? { rank: response.rank } : {}),
                    }),
                  });
                  screen.appendChild(shareEl);
                  shareEl.scrollIntoView({ block: 'nearest' });
                },
              }
            : {}),
        });
        show(screen);
        return;
      }
      case 'raid': {
        show(createRaidEditorScreen({ onBack: () => go({ name: 'result' }) }));
        return;
      }
      case 'leaderboard': {
        if (today === null) return go({ name: 'loading' });
        show(createLeaderboardScreen({ me: today.me, onBack: () => go({ name: route.from }) }));
        return;
      }
      case 'error': {
        show(
          createErrorScreen({
            message: route.message,
            backLabel: route.backLabel,
            onBack: () => {
              if (route.back.name === 'result' && getLastResult() === null) {
                toast('No result to show');
                go({ name: 'briefing' });
                return;
              }
              go(route.back);
            },
          }),
        );
        return;
      }
    }
  }

  return {
    start: () => {
      go(current);
    },
  };
};
