// Briefing (PRD §2.3): Warlord, raid preview, modifier, today's heroes, run mode and the start button.
import type { TodayResponse } from '../../shared/types';
import { button, h, panel } from '../ui/dom';
import { air, crown, gold, magic, physical, shield, skull } from '../ui/icons';
import { formatWarlordName, formatWarlordRaidLine, getRunModeNotice, summarizeRaidPreview } from './helpers';
import { HERO_INFO, MODIFIER_INFO, UNIT_INFO, unitPortrait, type HeroDamageDisplay } from './heroInfo';
import { createSettingsRow } from './settings';
import { iconEl, primaryButton, screenTitle } from './ui';

export type BriefingOptions = {
  today: TodayResponse;
  onStart: () => void;
  onLeaderboard: () => void;
};

const DAMAGE_ICON: Record<HeroDamageDisplay, { markup: string; label: string }> = {
  physical: { markup: physical({ size: 16 }), label: 'Physical damage' },
  magic: { markup: magic({ size: 16 }), label: 'Magic damage' },
  support: { markup: shield({ size: 16 }), label: 'Support' },
};

const raidPreview = (today: TodayResponse): HTMLElement => {
  const items = summarizeRaidPreview(today.raid);
  return h(
    'ul',
    { className: 'lc-raid-preview', ariaLabel: 'Wave 8 raid preview' },
    items.map((item) =>
      h(
        'li',
        {
          className: item.isBoss ? 'lc-raid-preview__item lc-raid-preview__item--boss' : 'lc-raid-preview__item',
          title: UNIT_INFO[item.unit].name,
        },
        [
          unitPortrait(item.unit),
          h('span', { className: 'lc-muted lc-num' }, `x${item.count}`),
          item.isBoss ? iconEl(skull({ size: 12, label: 'Boss' })) : null,
        ],
      ),
    ),
  );
};

const heroRow = (heroId: TodayResponse['heroes'][number]): HTMLElement => {
  const info = HERO_INFO[heroId];
  const dmg = DAMAGE_ICON[info.damageType];
  return h('li', { className: 'lc-row' }, [
    h('span', { className: 'lc-row__main' }, info.name),
    h('span', { className: 'lc-hero-tags', ariaLabel: `${dmg.label}${info.hitsAir ? ', hits air' : ''}` }, [
      h('span', { title: dmg.label }, iconEl(dmg.markup)),
      info.hitsAir ? h('span', { title: 'Hits air' }, iconEl(air({ size: 16 }))) : null,
    ]),
    h('span', { className: 'lc-row__meta' }, [iconEl(gold({ size: 14 })), info.cost]),
  ]);
};

export const createBriefingScreen = (opts: BriefingOptions): HTMLElement => {
  const { today } = opts;
  const notice = getRunModeNotice(today.me);
  const modifier = MODIFIER_INFO[today.modifier];
  const warlordBadge = today.warlord !== undefined ? 'Warlord' : 'Horde';

  const warlordPanel = panel(
    [
      h('div', { className: 'lc-warlord' }, [
        iconEl(crown({ size: 24 })),
        h('div', { className: 'lc-warlord__text' }, [
          h('span', { className: 'lc-badge lc-badge--warlord' }, warlordBadge),
          h('strong', { className: 'lc-warlord__name' }, formatWarlordName(today.warlord)),
        ]),
      ]),
      h('p', { className: 'lc-muted lc-line' }, formatWarlordRaidLine(today.warlord, today.warlordStats)),
      raidPreview(today),
    ],
    { variant: 'raised', title: 'Wave 8 raid' },
  );

  const modifierPanel = panel(
    h('p', { className: 'lc-line' }, [h('strong', null, `${modifier.name}: `), modifier.effect]),
    { variant: 'inset', title: 'Today’s modifier' },
  );

  const heroesPanel = panel(h('ul', { className: 'lc-list' }, today.heroes.map(heroRow)), {
    title: 'Your heroes',
  });

  const noticePanel = panel(
    h('p', { className: 'lc-notice' }, [
      notice.isWarning ? iconEl(skull({ size: 16 })) : null,
      h('strong', null, notice.label),
    ]),
    { variant: notice.isWarning ? 'danger' : 'inset', className: 'lc-mode-notice' },
  );

  return h('div', { className: 'lc-screen lc-screen--briefing' }, [
    screenTitle('Last Castle', `Day ${today.dayIndex}`),
    warlordPanel,
    modifierPanel,
    heroesPanel,
    noticePanel,
    primaryButton('Start siege', { fullWidth: true, onClick: opts.onStart }),
    button('Leaderboard', { fullWidth: true, onClick: opts.onLeaderboard }),
    createSettingsRow(),
  ]);
};
