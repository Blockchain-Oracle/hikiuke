/** Ending a run: every way out writes its status, its reason and one plain line to the trail. */

import type { RunStatus } from '@hikiuke/core/runs';
import { appendEvents } from '@hikiuke/db/queries/events';
import { insertNotice } from '@hikiuke/db/queries/notices';
import { transitionRun } from '@hikiuke/db/queries/runs';
import { requestStop } from '@hikiuke/db/queries/stop';
import { browserSessions } from './browser/sessions.ts';
import { notify } from './notify.ts';

const LIVE: RunStatus[] = ['queued', 'running', 'waiting_on_you', 'stopping', 'unknown'];

interface RunRef {
  readonly id: string;
  readonly userId: string;
}

export async function finishStopped(run: RunRef, reason: string) {
  await browserSessions.release(run.id);
  // Cancels anything still waiting (idempotent if the web app already did it).
  await requestStop(run.userId, reason, run.id);
  const moved = await transitionRun(run.id, LIVE, 'stopped', {
    endedAt: new Date(),
    stopReason: reason,
  });
  if (moved) {
    await appendEvents(run, [
      {
        kind: 'status',
        payload: { status: 'stopped', text: `Stopped (${reason}). Nothing is waiting to run.` },
      },
    ]);
  }
}

export async function finishSucceeded(run: RunRef, summary: string) {
  await browserSessions.release(run.id);
  const moved = await transitionRun(run.id, ['running'], 'succeeded', {
    endedAt: new Date(),
    summary,
  });
  if (moved)
    await appendEvents(run, [{ kind: 'status', payload: { status: 'succeeded', text: summary } }]);
}

export async function finishFailed(run: RunRef, reason: string) {
  await browserSessions.release(run.id);
  const moved = await transitionRun(run.id, LIVE, 'failed', {
    endedAt: new Date(),
    stopReason: reason,
  });
  if (!moved) return;
  await appendEvents(run, [
    { kind: 'status', payload: { status: 'failed', text: `Couldn't finish: ${reason}` } },
  ]);
  await insertNotice({
    userId: run.userId,
    runId: run.id,
    kind: 'failure',
    title: "A job couldn't finish",
    body: reason,
    fix: { kind: 'open_run', runId: run.id },
  });
  await notify({
    userId: run.userId,
    kind: 'failure',
    tag: `run-${run.id}`,
    title: "A job couldn't finish",
    body: reason,
    url: `/runs/${run.id}`,
  });
}
