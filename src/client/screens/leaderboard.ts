// Leaderboards (B-12 UI): Today and Hall of Warlords, top 10 rows with the player highlighted.
import type {
  LeaderboardEntry,
  LeaderboardResponse,
  LeaderboardScope,
  TodayResponse,
  WarlordHallEntry,
} from '../../shared/types';
import { button, h } from '../ui/dom';
import { crown } from '../ui/icons';
import { formatAvgHp, formatInt } from './helpers';
import { fetchLeaderboard } from './remote';
import { iconEl, screenTitle } from './ui';

export type LeaderboardOptions = {
  me: TodayResponse['me'];
  onBack: () => void;
};

const TOP_ROWS = 10;

const emptyState = (message: string): HTMLElement => h('p', { className: 'lc-muted lc-empty' }, message);

const todayRows = (
  entries: LeaderboardEntry[],
  me: LeaderboardEntry | undefined,
  username: string | undefined,
): HTMLElement => {
  const top = entries.slice(0, TOP_ROWS);
  const isMe = (e: LeaderboardEntry): boolean =>
    (username !== undefined && e.username === username) ||
    (me !== undefined && e.rank === me.rank && e.username === me.username);
  const row = (e: LeaderboardEntry, mine: boolean): HTMLElement =>
    h('li', { className: mine ? 'lc-row lc-row--highlight' : 'lc-row' }, [
      h('span', { className: 'lc-row__rank' }, e.rank),
      h('span', { className: 'lc-row__main' }, `u/${e.username}${mine ? ' (you)' : ''}`),
      h('span', { className: 'lc-row__meta' }, formatInt(e.score)),
    ]);
  const rows = top.map((e) => row(e, isMe(e)));
  if (me !== undefined && !top.some(isMe)) {
    rows.push(h('li', { className: 'lc-row-gap', ariaHidden: true }, '...'), row(me, true));
  }
  return h('ul', { className: 'lc-list' }, rows);
};

const warlordRows = (entries: WarlordHallEntry[]): HTMLElement =>
  h(
    'ul',
    { className: 'lc-list' },
    entries.slice(0, TOP_ROWS).map((e) =>
      h('li', { className: 'lc-row' }, [
        h('span', { className: 'lc-row__rank' }, e.rank),
        iconEl(crown({ size: 14 })),
        h('span', { className: 'lc-row__main' }, [`u/${e.username} `, h('span', { className: 'lc-muted' }, e.day)]),
        h('span', { className: 'lc-row__meta' }, `${formatAvgHp(e.avgHpDestroyed100)} / ${e.runs}`),
      ]),
    ),
  );

const renderBoard = (response: LeaderboardResponse, username: string | undefined): HTMLElement => {
  if (response.scope === 'today') {
    return response.entries.length === 0
      ? emptyState('No defenders yet today')
      : todayRows(response.entries, response.me, username);
  }
  return response.entries.length === 0 ? emptyState('No Warlords crowned yet') : warlordRows(response.entries);
};

export const createLeaderboardScreen = (opts: LeaderboardOptions): HTMLElement => {
  let scope: LeaderboardScope = 'today';
  let token = 0;
  const body = h('div', { className: 'lc-board', ariaLive: 'polite' });
  const tabs = h('div', { className: 'lc-tabs', role: 'tablist' });

  const load = async (): Promise<void> => {
    const mine = ++token;
    body.replaceChildren(emptyState('Loading...'));
    try {
      const response = await fetchLeaderboard(scope, opts.me);
      if (mine !== token) return;
      body.replaceChildren(renderBoard(response, opts.me.username));
    } catch (error) {
      if (mine !== token) return;
      body.replaceChildren(emptyState(error instanceof Error ? error.message : 'Leaderboard unavailable'));
    }
  };

  const renderTabs = (): void => {
    const tab = (label: string, value: LeaderboardScope): HTMLElement =>
      h(
        'button',
        {
          className: 'lc-tab',
          type: 'button',
          role: 'tab',
          ariaSelected: scope === value,
          onClick: () => {
            if (scope === value) return;
            scope = value;
            renderTabs();
            void load();
          },
        },
        label,
      );
    tabs.replaceChildren(tab('Today', 'today'), tab('Hall of Warlords', 'warlords'));
  };

  renderTabs();
  void load();

  return h('div', { className: 'lc-screen lc-screen--leaderboard' }, [
    screenTitle('Leaderboard'),
    tabs,
    body,
    button('Back', { fullWidth: true, onClick: opts.onBack }),
  ]);
};
