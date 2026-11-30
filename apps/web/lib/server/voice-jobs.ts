/** Opening a job by voice and saying what's going on: shared by both voice engines. */

import 'server-only';

import { insertAgentNote } from '@hikiuke/db/queries/notes';
import { createRun } from '@hikiuke/db/queries/runs';
import { listThreads } from '@hikiuke/db/queries/threads';
import { advance } from './queue.ts';
import { refuseNewRun, summaryFromRequest } from './run-gate.ts';

export type VoiceJobResult =
  | { ok: true; threadId: string | null; title: string }
  | { ok: false; reason: string };

/** A job handed over by voice is a normal job: its own thread, the same approvals, marked voice. */
export async function createVoiceJob(userId: string, request: string): Promise<VoiceJobResult> {
  const refused = await refuseNewRun(userId);
  if (refused) {
    const body = (await refused.json()) as { error?: { message?: string } };
    return { ok: false, reason: body.error?.message ?? 'it was refused' };
  }
  const run = await createRun({
    userId,
    source: 'voice',
    request,
    triggerSummary: summaryFromRequest(request),
  });
  await insertAgentNote({
    userId,
    kind: 'handoff',
    body: request,
    runId: run.id,
    threadId: run.threadId,
    data: { via: 'voice' },
  });
  await advance(run.id);
  return { ok: true, threadId: run.threadId, title: summaryFromRequest(request) };
}

export async function voiceStatus(userId: string): Promise<string> {
  const threads = await listThreads(userId);
  const working = threads.filter((t) => t.active > 0).map((t) => t.title);
  const waiting = threads.reduce((n, t) => n + t.waiting, 0);
  return `Working on ${working.length}: ${working.slice(0, 3).join('; ') || 'nothing'}. Waiting on the owner: ${waiting} decision(s).`;
}
