import { voiceTurn } from '@hikiuke/agent/voice';
import { insertAgentNote } from '@hikiuke/db/queries/notes';
import { createRun } from '@hikiuke/db/queries/runs';
import { listThreads } from '@hikiuke/db/queries/threads';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { readBody, withUser } from '@/lib/api';
import { auth } from '@/lib/auth';
import { advance } from '@/lib/server/queue';
import { refuseNewRun, summaryFromRequest } from '@/lib/server/run-gate';

const TURN_MAX_CHARS = 2_000;
const HISTORY_MAX = 24;

const turnSchema = z.object({
  text: z.string().trim().min(1).max(TURN_MAX_CHARS),
  history: z
    .array(z.object({ role: z.enum(['owner', 'agent']), text: z.string().max(TURN_MAX_CHARS) }))
    .max(HISTORY_MAX),
});

/**
 * One spoken turn (PLAN M6): the owner's words in, the agent's spoken reply out, plus any job it
 * opened. A job opened by voice is a normal job: its own thread, the same approvals, marked voice.
 */
export const POST = withUser(async ({ userId, request }) => {
  const body = await readBody(request, turnSchema);
  if (!body.ok) return body.response;
  const session = await auth.api.getSession({ headers: request.headers });
  const ownerName = session?.user.name.split(' ')[0] ?? 'the owner';

  const opened: Array<{ threadId: string | null; title: string }> = [];
  const result = await voiceTurn({
    ownerName,
    history: body.data.history,
    text: body.data.text,
    createJob: async (jobRequest) => {
      const refused = await refuseNewRun(userId);
      if (refused) {
        const reason = ((await refused.json()) as { error?: { message?: string } }).error?.message;
        return { ok: false, reason: reason ?? 'it was refused' };
      }
      const run = await createRun({
        userId,
        source: 'voice',
        request: jobRequest,
        triggerSummary: summaryFromRequest(jobRequest),
      });
      await insertAgentNote({
        userId,
        kind: 'handoff',
        body: jobRequest,
        runId: run.id,
        threadId: run.threadId,
        data: { via: 'voice' },
      });
      await advance(run.id);
      opened.push({ threadId: run.threadId, title: summaryFromRequest(jobRequest) });
      return { ok: true, title: summaryFromRequest(jobRequest) };
    },
    status: async () => {
      const threads = await listThreads(userId);
      const working = threads.filter((t) => t.active > 0).map((t) => t.title);
      const waiting = threads.reduce((n, t) => n + t.waiting, 0);
      return `Working on ${working.length}: ${working.slice(0, 3).join('; ') || 'nothing'}. Waiting on the owner: ${waiting} decision(s).`;
    },
  });
  return NextResponse.json({ reply: result.reply, opened });
});
