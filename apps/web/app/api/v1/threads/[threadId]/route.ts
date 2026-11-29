import { listActiveThreadRuns } from '@hikiuke/db/queries/runs';
import { deleteThread, getThread, updateThread } from '@hikiuke/db/queries/threads';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError, readBody, withUser } from '@/lib/api';
import { isUuid, loadThreadDetail } from '@/lib/server/threads';

const NOT_FOUND = "This thread doesn't exist, or it belongs to another account.";
const TITLE_MAX_CHARS = 80;

export const GET = withUser<{ threadId: string }>(async ({ userId, params }) => {
  const detail = await loadThreadDetail(userId, params.threadId);
  if (!detail) return apiError(404, 'not_found', NOT_FOUND);
  return NextResponse.json(detail);
});

const patchSchema = z.object({
  pinned: z.boolean().optional(),
  muted: z.boolean().optional(),
  archived: z.boolean().optional(),
  read: z.literal(true).optional(),
  title: z.string().trim().min(1).max(TITLE_MAX_CHARS).optional(),
});

/** Pin, mute, archive, mark read or rename. */
export const PATCH = withUser<{ threadId: string }>(async ({ userId, params, request }) => {
  if (!isUuid(params.threadId)) return apiError(404, 'not_found', NOT_FOUND);
  const body = await readBody(request, patchSchema);
  if (!body.ok) return body.response;
  const thread = await getThread(userId, params.threadId);
  if (!thread) return apiError(404, 'not_found', NOT_FOUND);
  if (thread.kind === 'agent' && (body.data.archived || body.data.pinned === false)) {
    return apiError(400, 'agent_thread', 'Your agent thread always stays at the top.');
  }
  const now = new Date();
  const updated = await updateThread(userId, thread.id, {
    ...(body.data.pinned === undefined ? {} : { pinnedAt: body.data.pinned ? now : null }),
    ...(body.data.muted === undefined ? {} : { muted: body.data.muted }),
    ...(body.data.archived === undefined ? {} : { archivedAt: body.data.archived ? now : null }),
    ...(body.data.read ? { lastReadAt: now } : {}),
    ...(body.data.title ? { title: body.data.title } : {}),
  });
  return NextResponse.json({ ok: true, id: updated?.id });
});

/** Deletes the thread, its runs, their steps and recordings. Refused while a job in it is working. */
export const DELETE = withUser<{ threadId: string }>(async ({ userId, params }) => {
  if (!isUuid(params.threadId)) return apiError(404, 'not_found', NOT_FOUND);
  const thread = await getThread(userId, params.threadId);
  if (!thread) return apiError(404, 'not_found', NOT_FOUND);
  if (thread.kind === 'agent') {
    return apiError(400, 'agent_thread', "Your agent thread can't be deleted.");
  }
  const active = await listActiveThreadRuns(userId, thread.id);
  if (active.length > 0) {
    return apiError(409, 'running', 'A job in this thread is still working. Stop it first.');
  }
  await deleteThread(userId, thread.id);
  return NextResponse.json({ ok: true });
});
