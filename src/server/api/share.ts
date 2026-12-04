// POST /api/share (B-13, PRD §2.8): posts the result as a comment from the player. User-initiated only.
import { context, reddit, redis } from '@devvit/web/server';
import type { Context } from 'hono';
import { formatShareText } from '../../shared/share';
import type { ShareResponse } from '../../shared/types';
import { keys } from '../core/keys';
import { jsonError } from './handlers';
import { parseNonNegInt } from './validate';

export { formatShareText } from '../../shared/share';

type CommentTarget = `t3_${string}` | `t1_${string}`;

const isCommentTarget = (id: string | undefined): id is CommentTarget =>
  id !== undefined && (id.startsWith('t3_') || id.startsWith('t1_'));

const parseRunId = (body: unknown): string | undefined => {
  if (typeof body !== 'object' || body === null || !('runId' in body)) {
    return undefined;
  }
  const { runId } = body;
  return typeof runId === 'string' && runId.length > 0 && runId.length <= 64 ? runId : undefined;
};

const warlordUsername = (specJson: string | undefined): string | undefined => {
  if (specJson === undefined) {
    return undefined;
  }
  try {
    const spec: unknown = JSON.parse(specJson);
    if (typeof spec !== 'object' || spec === null || !('warlord' in spec)) {
      return undefined;
    }
    const { warlord } = spec;
    if (typeof warlord !== 'object' || warlord === null || !('username' in warlord)) {
      return undefined;
    }
    return typeof warlord.username === 'string' ? warlord.username : undefined;
  } catch {
    return undefined;
  }
};

const dayIndexOf = (specJson: string | undefined): number | undefined => {
  if (specJson === undefined) {
    return undefined;
  }
  try {
    const spec: unknown = JSON.parse(specJson);
    if (typeof spec === 'object' && spec !== null && 'dayIndex' in spec) {
      const { dayIndex } = spec;
      return typeof dayIndex === 'number' && Number.isInteger(dayIndex) ? dayIndex : undefined;
    }
  } catch {
    return undefined;
  }
  return undefined;
};

const rankOf = async (day: string, userId: string): Promise<number | undefined> => {
  const lbKey = keys.dayLeaderboard(day);
  const [ascRank, card] = await Promise.all([redis.zRank(lbKey, userId), redis.zCard(lbKey)]);
  return ascRank === undefined ? undefined : Math.max(1, card - ascRank);
};

export const handlePostShare = async (c: Context) => {
  const userId = context.userId;
  if (!userId) {
    return jsonError(c, 401, 'Login required');
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return jsonError(c, 400, 'Invalid JSON body');
  }
  const runId = parseRunId(body);
  if (runId === undefined) {
    return jsonError(c, 400, 'runId is required');
  }

  const runKey = keys.run(runId);
  const run = await redis.hGetAll(runKey);
  if (!run.day) {
    return jsonError(c, 404, 'Run not found');
  }
  if (run.userId !== userId) {
    return jsonError(c, 403, 'Run does not belong to caller');
  }
  if (run.submitted !== '1' || (run.outcome !== 'victory' && run.outcome !== 'defeat')) {
    return jsonError(c, 409, 'Run not submitted');
  }
  if (run.commentUrl) {
    return c.json<ShareResponse>({ commentUrl: run.commentUrl }, 200);
  }

  const claimed = await redis.hSetNX(runKey, 'shared', '1');
  if (claimed !== 1) {
    const existing = await redis.hGet(runKey, 'commentUrl');
    return existing
      ? c.json<ShareResponse>({ commentUrl: existing }, 200)
      : jsonError(c, 409, 'Share already in progress');
  }

  const [specJson, storedPostId] = await Promise.all([
    redis.get(keys.daySpec(run.day)),
    redis.get(keys.dayPostId(run.day)),
  ]);
  const targetId = isCommentTarget(storedPostId) ? storedPostId : context.postId;
  const dayIndex = dayIndexOf(specJson);
  if (!isCommentTarget(targetId) || dayIndex === undefined) {
    await redis.hDel(runKey, ['shared']);
    return jsonError(c, 404, 'Day post not found');
  }

  const rank = run.ranked === '1' ? await rankOf(run.day, userId) : undefined;
  const warlord = warlordUsername(specJson);
  const text = formatShareText({
    dayIndex,
    outcome: run.outcome,
    castleHp: parseNonNegInt(run.castleHp),
    score: parseNonNegInt(run.score),
    ...(warlord !== undefined ? { warlord } : {}),
    ...(rank !== undefined ? { rank } : {}),
  });

  try {
    const comment = await reddit.submitComment({ id: targetId, text, runAs: 'USER' });
    await redis.hSet(runKey, { commentUrl: comment.url });
    return c.json<ShareResponse>({ commentUrl: comment.url }, 200);
  } catch {
    await redis.hDel(runKey, ['shared']);
    return jsonError(c, 503, 'Could not post comment');
  }
};
