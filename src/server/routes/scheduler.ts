import { Hono } from 'hono';
import type { TaskResponse } from '@devvit/web/server';
import { rollover } from '../core/day';

// Scheduler tasks (B-06): POST /internal/scheduler/rollover.
export const scheduler = new Hono();

scheduler.post('/rollover', async (c) => {
  try {
    await rollover();
    const response: TaskResponse = {};
    return c.json(response, 200);
  } catch (error) {
    console.error(`Error running daily rollover: ${error}`);
    return c.json({ status: 'error', message: 'Daily rollover failed' }, 500);
  }
});
