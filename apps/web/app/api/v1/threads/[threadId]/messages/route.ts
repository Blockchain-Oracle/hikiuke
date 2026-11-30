import {
  ATTACHMENTS_MAX,
  ATTACHMENTS_ONLY_TEXT,
  type Attachment,
  withAttachments,
} from '@hikiuke/core/attachments';
import { FOLLOW_UP_MARKER } from '@hikiuke/core/threads';
import { insertAgentNote, insertRunNote } from '@hikiuke/db/queries/notes';
import { createRun, listActiveThreadRuns } from '@hikiuke/db/queries/runs';
import { getThread, listThreadRuns, updateThread } from '@hikiuke/db/queries/threads';
import { uploadPrefix } from '@hikiuke/integrations/storage';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError, readBody, withUser } from '@/lib/api';
import { advance } from '@/lib/server/queue';
import { refuseNewRun, summaryFromRequest } from '@/lib/server/run-gate';
import { isUuid } from '@/lib/server/threads';

const MESSAGE_MAX_CHARS = 4_000;
/** How many earlier jobs in a thread a follow-up carries as context. */
const FOLLOW_UP_CONTEXT_RUNS = 3;
const CONTEXT_SUMMARY_MAX_CHARS = 600;
const NOT_FOUND = "This thread doesn't exist, or it belongs to another account.";

/** What POST /api/v1/uploads stores under the owner: `{uuid}/{safe name}`. */
const UPLOAD_KEY = /^[0-9a-f-]{36}\/[\w.\- ]{1,120}$/;
const MEDIA_TYPE = /^[\w.+-]+\/[\w.+-]+$/;

const messageSchema = z.object({
  text: z.string().trim().min(2).max(MESSAGE_MAX_CHARS),
  /** Photos and files from POST /api/v1/uploads ("show it the paper"). */
  attachments: z
    .array(
      z.object({ key: z.string().max(400), name: z.string().max(200), type: z.string().max(100) }),
    )
    .max(ATTACHMENTS_MAX)
    .default([]),
});

/** A thread's title: the owner's first line, or the file's name when they sent only files. */
function titleFrom(text: string, attachments: Attachment[]): string {
  const first = attachments[0];
  if (text !== ATTACHMENTS_ONLY_TEXT || !first) return summaryFromRequest(text);
  const more = attachments.length - 1;
  return summaryFromRequest(more > 0 ? `${first.name} and ${more} more` : first.name);
}

/** Earlier jobs in the thread, in the owner's words and the agent's closing summary. */
function followUpRequest(
  earlier: Array<{ request: string; summary: string | null; status: string }>,
  text: string,
): string {
  const lines = earlier
    .slice(-FOLLOW_UP_CONTEXT_RUNS)
    .map(
      (run, i) =>
        `${i + 1}. The owner asked: ${run.request.slice(0, CONTEXT_SUMMARY_MAX_CHARS)}\n   Outcome (${run.status}): ${(run.summary ?? 'no summary').slice(0, CONTEXT_SUMMARY_MAX_CHARS)}`,
    );
  return [
    'This continues earlier work in the same thread. What happened so far:',
    ...lines,
    '',
    `${FOLLOW_UP_MARKER}${text}`,
  ].join('\n');
}

/**
 * A message in a thread (messenger.md §5):
 * - in the agent thread it hands over a new job, which opens its own thread;
 * - in a thread with a job still working it reaches that job at its next step;
 * - otherwise it starts a follow-up job in the same thread, with what happened so far.
 */
export const POST = withUser<{ threadId: string }>(async ({ userId, params, request }) => {
  if (!isUuid(params.threadId)) return apiError(404, 'not_found', NOT_FOUND);
  const body = await readBody(request, messageSchema);
  if (!body.ok) return body.response;
  const thread = await getThread(userId, params.threadId);
  if (!thread) return apiError(404, 'not_found', NOT_FOUND);
  // Only the sender's own uploads can ride along, named the way they were stored.
  const own = uploadPrefix(userId);
  if (
    body.data.attachments.some(
      (a) => !UPLOAD_KEY.test(a.key.slice(own.length)) || !a.key.startsWith(own),
    )
  ) {
    return apiError(400, 'bad_attachment', 'That attachment belongs to another account.');
  }
  const attachments = body.data.attachments.map((a) => ({
    key: a.key,
    name: a.key.slice(a.key.lastIndexOf('/') + 1),
    type: MEDIA_TYPE.test(a.type) ? a.type : 'application/octet-stream',
  }));
  const text = withAttachments(body.data.text, attachments);

  if (thread.kind !== 'agent') {
    const active = await listActiveThreadRuns(userId, thread.id);
    const working = active[0];
    if (working) {
      await insertRunNote({ userId, runId: working.id, text });
      await updateThread(userId, thread.id, { lastReadAt: new Date() });
      return NextResponse.json({ outcome: 'note', threadId: thread.id, runId: working.id });
    }
  }

  const refused = await refuseNewRun(userId);
  if (refused) return refused;

  if (thread.kind === 'agent') {
    const run = await createRun({
      userId,
      source: 'hand_over',
      request: text,
      triggerSummary: titleFrom(body.data.text, attachments),
    });
    await insertAgentNote({
      userId,
      kind: 'handoff',
      body: body.data.text,
      data: attachments.length ? { attachments } : {},
      runId: run.id,
      threadId: run.threadId,
    });
    await advance(run.id);
    return NextResponse.json(
      { outcome: 'new_job', threadId: run.threadId, runId: run.id },
      { status: 201 },
    );
  }

  const earlier = await listThreadRuns(userId, thread.id);
  const run = await createRun({
    userId,
    source: 'hand_over',
    request: earlier.length ? followUpRequest(earlier, text) : text,
    triggerSummary: titleFrom(body.data.text, attachments),
    routineId: thread.routineId,
    threadId: thread.id,
  });
  await updateThread(userId, thread.id, { lastReadAt: new Date() });
  await advance(run.id);
  return NextResponse.json(
    { outcome: 'follow_up', threadId: thread.id, runId: run.id },
    { status: 201 },
  );
});
