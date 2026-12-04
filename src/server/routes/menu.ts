import { Hono } from 'hono';
import { context } from '@devvit/web/server';
import type { UiResponse } from '@devvit/web/shared';
import { getActiveDay, loadDefaultRaid, rollover } from '../core/day';
import { ensureDayPost } from '../core/post';

export const menu = new Hono();

const postPermalinkUrl = (postId: string): string =>
  `https://reddit.com/r/${context.subredditName}/comments/${postId}`;

menu.post('/advance-day', async (c) => {
  try {
    const active = await rollover();
    const postId = await ensureDayPost(active.spec);

    return c.json<UiResponse>(
      {
        navigateTo: postPermalinkUrl(postId),
      },
      200
    );
  } catch (error) {
    console.error(`Error advancing day: ${error}`);
    return c.json<UiResponse>(
      {
        showToast: 'Failed to advance to next day',
      },
      400
    );
  }
});

menu.post('/post-create', async (c) => {
  try {
    const active = await getActiveDay();
    const postId = await ensureDayPost(active.spec);

    return c.json<UiResponse>(
      {
        navigateTo: postPermalinkUrl(postId),
      },
      200
    );
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<UiResponse>(
      {
        showToast: 'Failed to create post',
      },
      400
    );
  }
});

menu.post('/default-raid', async (c) => {
  try {
    const currentRaid = await loadDefaultRaid();

    return c.json<UiResponse>(
      {
        showForm: {
          name: 'defaultRaidForm',
          form: {
            title: 'LAST CASTLE: Set default raid',
            description:
              'Fallback RaidSpec JSON used when no Warlord is eligible (budget <= 30, <= 12 units, <= 1 boss).',
            acceptLabel: 'Save default raid',
            fields: [
              {
                name: 'raidJson',
                label: 'Default Raid JSON',
                type: 'paragraph',
                required: true,
                lineHeight: 10,
                defaultValue: JSON.stringify(currentRaid, null, 2),
              },
            ],
          },
        },
      },
      200
    );
  } catch (error) {
    console.error(`Error opening default raid form: ${error}`);
    return c.json<UiResponse>(
      {
        showToast: 'Failed to load default raid',
      },
      400
    );
  }
});
