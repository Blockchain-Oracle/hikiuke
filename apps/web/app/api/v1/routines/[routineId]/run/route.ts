import { getControls } from '@hikiuke/db/queries/controls';
import { getRoutine } from '@hikiuke/db/queries/routines';
import { createRun } from '@hikiuke/db/queries/runs';
import { NextResponse } from 'next/server';
import { apiError, withUser } from '@/lib/api';
import { advance } from '@/lib/server/queue';

/** Run a scheduled routine now, without waiting for its time. */
export const POST = withUser<{ routineId: string }>(async ({ userId, params }) => {
  const routine = await getRoutine(userId, params.routineId).catch(() => null);
  if (!routine)
    return apiError(
      404,
      'not_found',
      "This routine doesn't exist, or it belongs to another account.",
    );
  if (routine.trigger.kind !== 'schedule') {
    return apiError(
      400,
      'not_scheduled',
      'This routine runs when new mail arrives, not on demand.',
    );
  }
  if ((await getControls(userId)).stopped) {
    return apiError(409, 'stopped_everything', 'Everything is stopped. Resume to run it.');
  }
  const run = await createRun({
    userId,
    source: 'routine',
    routineId: routine.id,
    request: routine.instruction,
    triggerSummary: `${routine.name}, run by you`,
  });
  await advance(run.id);
  return NextResponse.json({ run: { id: run.id } }, { status: 201 });
});
