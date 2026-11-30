import { ownerMessage } from '@hikiuke/core/attachments';
import { getThread, listThreadRuns } from '@hikiuke/db/queries/threads';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError, readBody, withUser } from '@/lib/api';
import { isUuid } from '@/lib/server/threads';
import { createDailyJob } from '@/lib/server/voice-jobs';

const NOT_FOUND = "This thread doesn't exist, or it belongs to another account.";
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * "Do this every day" after a finished job: the same request becomes a daily routine at the time
 * the owner picks, in its own channel. Files attached to the job aren't carried over.
 */
export const POST = withUser<{ threadId: string }>(async ({ userId, params, request }) => {
  if (!isUuid(params.threadId)) return apiError(404, 'not_found', NOT_FOUND);
  const body = await readBody(request, z.object({ time: z.string().regex(TIME) }));
  if (!body.ok) return body.response;
  const thread = await getThread(userId, params.threadId);
  if (thread?.kind !== 'job') return apiError(404, 'not_found', NOT_FOUND);
  const last = (await listThreadRuns(userId, thread.id)).at(-1);
  if (!last) return apiError(409, 'nothing_ran', 'Nothing has run in this thread yet.');
  const result = await createDailyJob(
    userId,
    { request: ownerMessage(last.request).text, title: thread.title, time: body.data.time },
    { runNow: false },
  );
  if (!result.ok) return apiError(409, 'refused', result.reason);
  return NextResponse.json(result, { status: 201 });
});
