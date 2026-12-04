// Result (PRD §2.3, US-5): outcome, castle hearts, score breakdown, rank, Warlord raid line and next actions.
import type { RunSubmitResponse, TodayResponse } from '../../shared/types';
import { button, h, panel } from '../ui/dom';
import { gold, heart, heartEmpty, share, skull, sword, trophy } from '../ui/icons';
import { computeHearts, computeScoreBreakdown, formatInt, formatWarlordRaidLine, isLoggedIn } from './helpers';
import { createSettingsRow } from './settings';
import { iconEl, primaryButton, screenTitle } from './ui';

export type ResultOptions = {
  today: TodayResponse;
  response: RunSubmitResponse;
  ranked: boolean;
  onForgeRaid: () => void;
  onLeaderboard: () => void;
  onPracticeAgain: () => void;
  /** Opens the share preview; omitted (button disabled) for logged-out or unverified runs. */
  onShare?: () => void;
};

const scoreRow = (label: string, detail: string, points: number): HTMLElement =>
  h('li', { className: 'lc-row' }, [
    h('span', { className: 'lc-row__main' }, [label, h('span', { className: 'lc-muted' }, ` ${detail}`)]),
    h('span', { className: 'lc-row__meta' }, formatInt(points)),
  ]);

export const createResultScreen = (opts: ResultOptions): HTMLElement => {
  const { today, response, ranked } = opts;
  const { result } = response;
  const victory = result.outcome === 'victory';
  const hearts = computeHearts(result.castleHp);
  const breakdown = computeScoreBreakdown(result, response.score);

  const heartIcons = h(
    'span',
    { className: 'lc-hearts__icons', ariaHidden: true },
    Array.from({ length: hearts.total }, (_, i) =>
      iconEl(i < hearts.filled ? heart({ size: 16 }) : heartEmpty({ size: 16 })),
    ),
  );

  const outcomePanel = panel(
    [
      h('div', { className: 'lc-outcome' }, [
        iconEl(victory ? trophy({ size: 28 }) : skull({ size: 28 })),
        h('h2', { className: 'lc-title' }, victory ? 'Victory' : 'Defeat'),
      ]),
      h('div', { className: 'lc-hearts', ariaLabel: `Castle ${hearts.hp} of ${hearts.maxHp} HP` }, [
        heartIcons,
        h('span', { className: 'lc-hearts__count' }, `${hearts.hp}/${hearts.maxHp} HP`),
      ]),
    ],
    { variant: victory ? 'raised' : 'danger' },
  );

  const scorePanel = panel(
    [
      h('ul', { className: 'lc-list' }, [
        scoreRow('Castle HP', `${breakdown.castleHp} x 1000`, breakdown.castlePoints),
        scoreRow('Gold left', `${breakdown.goldRemaining}`, breakdown.goldPoints),
        scoreRow('Raid killed', `${breakdown.killedRaidCost} x 10`, breakdown.killPoints),
        h('li', { className: 'lc-row lc-row--highlight' }, [
          h('span', { className: 'lc-row__main' }, 'Total'),
          h('span', { className: 'lc-row__meta' }, [iconEl(gold({ size: 14 })), formatInt(breakdown.total)]),
        ]),
      ]),
      ranked
        ? h(
            'p',
            { className: 'lc-line lc-rank' },
            response.rank !== undefined ? `Rank #${formatInt(response.rank)} today` : 'Ranked run recorded',
          )
        : h('p', { className: 'lc-muted lc-line' }, 'Practice run - not ranked'),
    ],
    { title: 'Score' },
  );

  const raidLine = h(
    'p',
    { className: 'lc-muted lc-line' },
    formatWarlordRaidLine(today.warlord, today.warlordStats),
  );

  const actions = h('div', { className: 'lc-stack' }, [
    isLoggedIn(today.me)
      ? primaryButton('Forge Your Raid', {
          fullWidth: true,
          icon: sword({ size: 16 }),
          onClick: opts.onForgeRaid,
        })
      : null,
    button('Leaderboard', { fullWidth: true, icon: trophy({ size: 16 }), onClick: opts.onLeaderboard }),
    button('Practice again', { fullWidth: true, onClick: opts.onPracticeAgain }),
    button('Share', {
      fullWidth: true,
      icon: share({ size: 16 }),
      disabled: opts.onShare === undefined,
      title: opts.onShare === undefined ? 'Log in to share a verified run' : 'Share in the comments',
      ...(opts.onShare !== undefined ? { onClick: opts.onShare } : {}),
    }),
  ]);

  return h('div', { className: 'lc-screen lc-screen--result' }, [
    screenTitle('Last Castle', `Day ${today.dayIndex}`),
    outcomePanel,
    scorePanel,
    raidLine,
    actions,
    createSettingsRow(),
  ]);
};
