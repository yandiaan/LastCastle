import { Hono } from 'hono';

// Client API (PRD §4.5). Owned by the server-core task (B-03/B-04/B-07/B-12/B-13).
export const api = new Hono();
