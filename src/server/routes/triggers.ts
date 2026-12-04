import { Hono } from 'hono';
import { context } from '@devvit/web/server';
import type { OnAppInstallRequest, TriggerResponse } from '@devvit/web/shared';
import { getActiveDay } from '../core/day';
import { ensureDayPost } from '../core/post';

export const triggers = new Hono();

triggers.post('/on-app-install', async (c) => {
  try {
    const input = await c.req.json<OnAppInstallRequest>().catch(() => null);
    const active = await getActiveDay();
    const postId = await ensureDayPost(active.spec);
    const triggerType = input?.type ?? 'AppInstall';

    return c.json<TriggerResponse>(
      {
        status: 'success',
        message: `Post ${postId} ensured for ${active.day} in subreddit ${context.subredditName} (trigger: ${triggerType})`,
      },
      200
    );
  } catch (error) {
    console.error(`Error handling on-app-install: ${error}`);
    return c.json<TriggerResponse>(
      {
        status: 'error',
        message: 'Failed to initialize active day post',
      },
      400
    );
  }
});
