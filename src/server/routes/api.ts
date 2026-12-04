import { Hono } from 'hono';
import type { ApiError } from '../../shared/types';
import {
  handleGetLeaderboard,
  handleGetRaidMine,
  handleGetToday,
  handlePostRaid,
  handlePostRunStart,
  handlePostRunSubmit,
  handlePostSettings,
} from '../api/handlers';
import { handlePostShare } from '../api/share';

// Client API (PRD §4.5). Owned by B-03/B-04/B-07/B-12 (POST /api/share is B-13).
export const api = new Hono();

api.get('/today', handleGetToday);
api.post('/run/start', handlePostRunStart);
api.post('/run/submit', handlePostRunSubmit);
api.get('/leaderboard', handleGetLeaderboard);
api.get('/raid/mine', handleGetRaidMine);
api.post('/raid', handlePostRaid);
api.post('/settings', handlePostSettings);
api.post('/share', handlePostShare);

api.notFound((c) => c.json<ApiError>({ status: 'error', message: 'Not found' }, 404));

api.onError((err, c) => {
  console.error('[api]', err instanceof Error ? err.message : 'Unexpected server error');
  return c.json<ApiError>({ status: 'error', message: 'Internal server error' }, 500);
});
