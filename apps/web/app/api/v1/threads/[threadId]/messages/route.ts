import { insertAgentNote, insertRunNote } from '@hikiuke/db/queries/notes';
import { createRun, listActiveThreadRuns } from '@hikiuke/db/queries/runs';
import { getThread, listThreadRuns, updateThread } from '@hikiuke/db/queries/threads';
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

const messageSchema = z.object({ text: z.string().trim().min(2).max(MESSAGE_MAX_CHARS) });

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
    `Now the owner says: ${text}`,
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
  const text = body.data.text;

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
      triggerSummary: summaryFromRequest(text),
    });
    await insertAgentNote({
      userId,
      kind: 'handoff',
      body: text,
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
    triggerSummary: summaryFromRequest(text),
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
