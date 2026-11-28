/**
 * routine.tick: a scheduled routine's moment came (pg-boss cron in the owner's time zone).
 * It starts a run only if the routine is still active and the owner hasn't stopped everything.
 */

import { getControls } from '@hikiuke/db/queries/controls';
import { loadRoutineForWorker } from '@hikiuke/db/queries/routines';
import { createRun } from '@hikiuke/db/queries/runs';
import { enqueueAdvance } from '@hikiuke/db/queue';
import type { PgBoss } from 'pg-boss';

export async function routineTick(routineId: string, boss: PgBoss) {
  const routine = await loadRoutineForWorker(routineId);
  if (routine?.status !== 'active') return;
  if ((await getControls(routine.userId)).stopped) return;
  const timezone =
    routine.trigger.kind === 'schedule' ? (routine.trigger.timezone ?? 'UTC') : 'UTC';
  const day = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date());
  const run = await createRun({
    userId: routine.userId,
    source: 'routine',
    routineId: routine.id,
    request: routine.instruction,
    triggerSummary: `${routine.name}, ${day}`,
  });
  await enqueueAdvance(boss, run.id);
}
