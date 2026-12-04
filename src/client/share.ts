// Share-as-comment control (B-13, PRD §2.8 / US-6). The result screen mounts it; the API call
// happens only on an explicit tap of "Post comment".
import { navigateTo } from '@devvit/web/client';
import { shareRun } from './api';
import { useFixture } from './fixtures/today';
import { button, h, panel, toast } from './ui/dom';
import { renderIcon } from './ui/icons';

export { formatShareText as formatSharePreview } from '../shared/share';

export type ShareControlOptions = {
  runId: string;
  previewText: string;
};

const FIXTURE_COMMENT_URL = 'https://www.reddit.com/r/LastCastle/comments/fixture/day/comment/';

const postShare = async (runId: string): Promise<string> => {
  if (useFixture()) {
    return FIXTURE_COMMENT_URL;
  }
  return (await shareRun(runId)).commentUrl;
};

export const createShareControl = (opts: ShareControlOptions): HTMLElement => {
  const preview = h('pre', { className: 'lc-num', style: { margin: '0', 'white-space': 'pre-wrap' } }, opts.previewText);
  const actions = h('div', { style: { display: 'grid', gap: '8px' } });
  const root = panel([preview, actions], { title: 'Share result', variant: 'inset' });

  const postButton = button('Post comment', {
    variant: 'primary',
    icon: renderIcon('share'),
    fullWidth: true,
    onClick: () => {
      postButton.disabled = true;
      postShare(opts.runId)
        .then((commentUrl) => {
          actions.replaceChildren(
            button('Comment posted', { variant: 'secondary', fullWidth: true, disabled: true }),
            button('View comment', {
              variant: 'ghost',
              fullWidth: true,
              onClick: () => navigateTo(commentUrl),
            }),
          );
          toast('Comment posted', { variant: 'success' });
        })
        .catch(() => {
          postButton.disabled = false;
          toast('Could not post comment', { variant: 'error' });
        });
    },
  });
  actions.appendChild(postButton);

  return root;
};
