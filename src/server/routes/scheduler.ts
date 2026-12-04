import { Hono } from 'hono';

// Scheduler tasks (B-06): POST /internal/scheduler/rollover.
export const scheduler = new Hono();
