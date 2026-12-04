import { Hono } from 'hono';
import { redis } from '@devvit/web/server';
import type { UiResponse } from '@devvit/web/shared';
import { keys } from '../core/keys';
import { isRecord, parseRaidJson } from '../lifecycle/parse';

export const forms = new Hono();

forms.post('/default-raid-submit', async (c) => {
  try {
    const body: unknown = await c.req.json().catch(() => null);
    const rawRaidJson =
      isRecord(body) && typeof body.raidJson === 'string' ? body.raidJson : '';

    const parsed = parseRaidJson(rawRaidJson);
    if (parsed.raid === null) {
      return c.json<UiResponse>(
        {
          showToast: `Invalid default raid: ${parsed.errors.join(' ')}`,
        },
        200
      );
    }

    await redis.set(keys.defaultRaid(), JSON.stringify(parsed.raid));
    return c.json<UiResponse>(
      {
        showToast: 'Default raid saved.',
      },
      200
    );
  } catch (error) {
    console.error(`Error saving default raid: ${error}`);
    return c.json<UiResponse>(
      {
        showToast: 'Failed to save default raid.',
      },
      400
    );
  }
});
