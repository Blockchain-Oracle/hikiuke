import { isActiveRun } from '@hikiuke/core/runs';
import { getRun } from '@hikiuke/db/queries/runs';
import { createShareLink, getLiveShareLink, revokeShareLinks } from '@hikiuke/db/queries/shares';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError, readBody, withUser } from '@/lib/api';
import { newShareToken, replayUrl } from '@/lib/server/replay';
import { isUuid } from '@/lib/server/threads';

const DAY_MS = 24 * 60 * 60 * 1000;
const NOT_FOUND = "This run doesn't exist, or it belongs to another account.";

/** SHARE_DAYS: a day for a quick look, a week for judging. */
const shareSchema = z.object({ days: z.union([z.literal(1), z.literal(7)]) });

async function ownRun(userId: string, runId: string) {
  return isUuid(runId) ? getRun(userId, runId) : null;
}

/** Whether this run has a live replay link (the link itself was shown once, when it was made). */
export const GET = withUser<{ runId: string }>(async ({ userId, params }) => {
  if (!(await ownRun(userId, params.runId))) return apiError(404, 'not_found', NOT_FOUND);
  return NextResponse.json({ link: await getLiveShareLink(userId, params.runId) });
});

/** A new read-only replay link for a finished run; it replaces any earlier one. */
export const POST = withUser<{ runId: string }>(async ({ userId, params, request }) => {
  const run = await ownRun(userId, params.runId);
  if (!run) return apiError(404, 'not_found', NOT_FOUND);
  if (isActiveRun(run.status) || run.status === 'stopping') {
    return apiError(409, 'still_working', 'Share it once the job has finished.');
  }
  const body = await readBody(request, shareSchema);
  if (!body.ok) return body.response;
  const { token, hash } = newShareToken();
  const expiresAt = new Date(Date.now() + body.data.days * DAY_MS);
  await createShareLink({ userId, runId: run.id, tokenHash: hash, expiresAt });
  return NextResponse.json(
    { url: replayUrl(token), expiresAt: expiresAt.toISOString() },
    { status: 201 },
  );
});

/** Stop sharing: the link stops working at once. */
export const DELETE = withUser<{ runId: string }>(async ({ userId, params }) => {
  if (!(await ownRun(userId, params.runId))) return apiError(404, 'not_found', NOT_FOUND);
  await revokeShareLinks(userId, params.runId);
  return NextResponse.json({ ok: true });
});
