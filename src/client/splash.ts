// LAST CASTLE — Inline splash entrypoint (feed view, no Phaser).
import { requestExpandedMode } from '@devvit/web/client';
import type { LeaderboardEntry, TodayResponse } from '../shared/types';
import { getToday } from './api';
import { FIXTURE_TODAY, useFixture } from './fixtures/today';
import { svgNode } from './ui/dom';
import { crown, sword, trophy } from './ui/icons';
import { initPreferences } from './ui/preferences';

const formatScore = (score: number): string => score.toLocaleString('en-US');

const mountIcon = (slot: HTMLElement | null, markup: string): void => {
  const icon = svgNode(markup);
  if (!slot || !icon) return;
  icon.classList.add('lc-icon');
  slot.replaceChildren(icon);
};

const formatRule = (data: TodayResponse): string =>
  data.warlord
    ? `Survive 8 waves. The last one was built by u/${data.warlord.username}.`
    : "Survive 8 waves. The horde's raid awaits.";

const formatRaidStats = (data: TodayResponse): string | null => {
  const stats = data.warlordStats;
  if (!data.warlord || !stats || stats.runs <= 0) return null;
  return `u/${data.warlord.username}'s raid: ${stats.breached} castles breached, ${stats.fallen} fallen`;
};

const formatStatus = (me: TodayResponse['me']): string => {
  let base = 'Not played yet';
  if (me.rankedUsed) {
    const parts: string[] = [];
    if (me.score !== undefined) parts.push(`score ${formatScore(me.score)}`);
    if (me.rank !== undefined) parts.push(`rank #${me.rank}`);
    base = parts.length > 0 ? `Ranked run used - ${parts.join(', ')}` : 'Ranked run used';
  }
  if (me.streak <= 0) return base;
  return `${base} · Streak ${me.streak} ${me.streak === 1 ? 'day' : 'days'}`;
};

const textEl = (tag: string, className: string, text: string): HTMLElement => {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
};

const renderTop3 = (
  list: HTMLElement,
  entries: readonly LeaderboardEntry[],
  myUsername: string | undefined,
): void => {
  list.removeAttribute('aria-busy');
  const rows: HTMLElement[] = entries.slice(0, 3).map((entry) => {
    const li = document.createElement('li');
    li.className =
      entry.username === myUsername ? 'lc-row lc-row--highlight splash-lb__row' : 'lc-row splash-lb__row';
    li.append(
      textEl('span', 'lc-row__rank splash-lb__rank', `#${entry.rank}`),
      textEl('span', 'lc-row__main splash-lb__name', `u/${entry.username}`),
      textEl('span', 'lc-row__meta lc-num splash-lb__score', formatScore(entry.score)),
    );
    return li;
  });
  if (rows.length === 0) {
    rows.push(textEl('li', 'lc-row splash-lb__row splash-lb__empty', 'No ranked runs yet'));
  }
  list.replaceChildren(...rows);
};

const byId = (id: string): HTMLElement | null => document.getElementById(id);

const renderToday = (data: TodayResponse): void => {
  initPreferences(data.me.settings);

  const day = byId('splash-day');
  if (day) day.textContent = `Day ${data.dayIndex}`;

  const rule = byId('splash-rule');
  if (rule) rule.textContent = formatRule(data);

  const badge = byId('splash-warlord-badge');
  if (badge && data.warlord) {
    const icon = svgNode(crown({ size: 12 }));
    if (icon) {
      icon.classList.add('lc-icon');
      badge.replaceChildren(icon);
    }
    badge.append(textEl('span', 'splash-warlord__name', `WARLORD u/${data.warlord.username}`));
    badge.hidden = false;
  }

  const raidStats = byId('splash-raid-stats');
  const statsText = formatRaidStats(data);
  if (raidStats && statsText !== null) {
    raidStats.textContent = statsText;
    raidStats.hidden = false;
  }

  const top3 = byId('splash-top3');
  if (top3) renderTop3(top3, data.top3, data.me.username);

  const status = byId('splash-status');
  if (status) {
    status.textContent = formatStatus(data.me);
    status.classList.toggle('splash-status--ranked', data.me.rankedUsed);
  }

  const label = byId('splash-cta-label');
  if (label) label.textContent = data.me.rankedUsed ? 'PRACTICE' : 'DEFEND';
};

const renderError = (): void => {
  const top3 = byId('splash-top3');
  if (top3) {
    top3.removeAttribute('aria-busy');
    top3.replaceChildren(textEl('li', 'lc-row splash-lb__row splash-lb__empty', '—'));
  }
  const status = byId('splash-status');
  if (status) {
    status.textContent = "Couldn't load today's siege";
    status.classList.add('splash-status--error');
  }
};

const bindCta = (): void => {
  const cta = byId('splash-cta');
  if (!cta) return;
  cta.addEventListener('click', (event: MouseEvent) => {
    try {
      requestExpandedMode(event, 'game');
    } catch {
      // No host bridge in local preview outside Reddit.
    }
  });
};

const init = async (): Promise<void> => {
  mountIcon(byId('splash-trophy-slot'), trophy({ size: 12 }));
  mountIcon(byId('splash-cta-icon'), sword({ size: 18 }));
  bindCta();

  if (useFixture()) {
    renderToday(FIXTURE_TODAY);
    return;
  }
  try {
    renderToday(await getToday());
  } catch {
    renderError();
  }
};

void init();
