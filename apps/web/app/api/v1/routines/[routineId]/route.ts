import { deleteRoutine, getRoutine, setRoutineStatus } from '@hikiuke/db/queries/routines';
import { getSender, unscheduleRoutine } from '@hikiuke/db/queue';
import { stopWatching } from '@hikiuke/integrations/composio-triggers';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError, readBody, withUser } from '@/lib/api';
import { resumeRoutine } from '@/lib/server/routine-connections';

/** Pause or resume one routine. Resume needs every account it uses to be connected. */
export const POST = withUser<{ routineId: string }>(async ({ userId, request, params }) => {
  const body = await readBody(request, z.object({ status: z.enum(['active', 'paused']) }));
  if (!body.ok) return body.response;
  if (body.data.status === 'active') {
    const resumed = await resumeRoutine(userId, params.routineId);
    if (!resumed.ok) {
      return apiError(resumed.code === 'not_found' ? 404 : 409, resumed.code, resumed.message);
    }
    return NextResponse.json({ status: 'active' });
  }
  const routine = await setRoutineStatus(userId, params.routineId, body.data.status).catch(
    () => null,
  );
  if (!routine)
    return apiError(
      404,
      'not_found',
      "This routine doesn't exist, or it belongs to another account.",
    );
  return NextResponse.json({ status: routine.status });
});

/** Remove a routine and whatever wakes it (its schedule, or Gmail's new-mail trigger). */
export const DELETE = withUser<{ routineId: string }>(async ({ userId, params }) => {
  const routine = await getRoutine(userId, params.routineId).catch(() => null);
  if (!routine)
    return apiError(
      404,
      'not_found',
      "This routine doesn't exist, or it belongs to another account.",
    );
  if (routine.trigger.kind === 'schedule') await unscheduleRoutine(await getSender(), routine.id);
  if (routine.trigger.kind === 'email' && routine.trigger.composioTriggerId) {
    await stopWatching(routine.trigger.composioTriggerId).catch(() => {});
  }
  await deleteRoutine(userId, routine.id);
  return NextResponse.json({ ok: true });
});
