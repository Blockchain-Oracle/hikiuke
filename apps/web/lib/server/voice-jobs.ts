/** Opening a job by voice and saying what's going on: shared by both voice engines. */

import 'server-only';

import { dailyCron, dailyJobInstruction } from '@hikiuke/core/routines';
import { insertAgentNote } from '@hikiuke/db/queries/notes';
import { insertRoutine } from '@hikiuke/db/queries/routines';
import { createRun } from '@hikiuke/db/queries/runs';
import { getSettings } from '@hikiuke/db/queries/settings';
import { ensureRoutineChannel, listThreads } from '@hikiuke/db/queries/threads';
import { getSender, scheduleRoutine } from '@hikiuke/db/queue';
import { advance } from './queue.ts';
import { refuseNewRun, summaryFromRequest } from './run-gate.ts';

export type VoiceJobResult =
  | { ok: true; threadId: string | null; title: string }
  | { ok: false; reason: string };

/** A job handed over by voice is a normal job: its own thread, the same approvals, marked voice. */
export async function createVoiceJob(
  userId: string,
  request: string,
  title?: string,
): Promise<VoiceJobResult> {
  const refused = await refuseNewRun(userId);
  if (refused) {
    const body = (await refused.json()) as { error?: { message?: string } };
    return { ok: false, reason: body.error?.message ?? 'it was refused' };
  }
  // The voice agent names the job in a few words; without one, the request's first line.
  const name = summaryFromRequest(title ?? request);
  const run = await createRun({ userId, source: 'voice', request, triggerSummary: name });
  await insertAgentNote({
    userId,
    kind: 'handoff',
    body: request,
    runId: run.id,
    threadId: run.threadId,
    data: { via: 'voice' },
  });
  await advance(run.id);
  return { ok: true, threadId: run.threadId, title: name };
}

/**
 * "Every morning, check …": a routine that runs the owner's request every day at that time, in its
 * own channel. It also runs once now, so the first answer doesn't wait until tomorrow.
 */
export async function createVoiceRoutine(
  userId: string,
  job: { request: string; title: string; time: string },
): Promise<VoiceJobResult> {
  return createDailyJob(userId, job, { runNow: true });
}

/**
 * A routine that runs the owner's request every day at a time, in its own channel. A voice call
 * runs it once now too, so the first answer doesn't wait; "Do this every day" after a finished job
 * doesn't, because that job just ran.
 */
export async function createDailyJob(
  userId: string,
  job: { request: string; title: string; time: string },
  options: { runNow: boolean },
): Promise<VoiceJobResult> {
  const refused = await refuseNewRun(userId);
  if (refused) {
    const body = (await refused.json()) as { error?: { message?: string } };
    return { ok: false, reason: body.error?.message ?? 'it was refused' };
  }
  const timezone = (await getSettings(userId))?.timezone ?? 'UTC';
  const cron = dailyCron(job.time);
  const name = summaryFromRequest(job.title);
  const instruction = dailyJobInstruction(job.request);
  const routine = await insertRoutine({
    userId,
    template: 'daily_job',
    name,
    instruction,
    trigger: { kind: 'schedule', cron, time: job.time, timezone },
    authority: {},
  });
  if (!routine) return { ok: false, reason: "the routine couldn't be saved" };
  await scheduleRoutine(await getSender(), routine.id, cron, timezone);
  const channel = await ensureRoutineChannel(userId, routine.id);
  const title = `${name} · every day at ${job.time}`;
  if (!options.runNow) return { ok: true, threadId: channel.id, title };
  const run = await createRun({
    userId,
    source: 'voice',
    routineId: routine.id,
    request: instruction,
    triggerSummary: `${name}, first run`,
  });
  await insertAgentNote({
    userId,
    kind: 'handoff',
    body: `Every day at ${job.time}: ${job.request}`,
    runId: run.id,
    threadId: channel.id,
    data: { via: 'voice', routineId: routine.id },
  });
  await advance(run.id);
  return { ok: true, threadId: channel.id, title };
}

export async function voiceStatus(userId: string): Promise<string> {
  const threads = await listThreads(userId);
  const working = threads.filter((t) => t.active > 0).map((t) => t.title);
  const waiting = threads.reduce((n, t) => n + t.waiting, 0);
  return `Working on ${working.length}: ${working.slice(0, 3).join('; ') || 'nothing'}. Waiting on the owner: ${waiting} decision(s).`;
}
