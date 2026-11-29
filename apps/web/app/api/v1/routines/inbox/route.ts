import { ROUTINE_TEMPLATE_INFO } from '@hikiuke/core/routines';
import { getActiveConnection } from '@hikiuke/db/queries/connections';
import {
  deleteRoutine,
  getRoutineByTemplate,
  INBOX_TEMPLATE,
  insertRoutine,
} from '@hikiuke/db/queries/routines';
import { stopWatching, watchInbox } from '@hikiuke/integrations/composio-triggers';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError, readBody, withUser } from '@/lib/api';
import { resumeRoutine } from '@/lib/server/routine-connections';

export const GET = withUser(async ({ userId }) => {
  const routine = await getRoutineByTemplate(userId, INBOX_TEMPLATE);
  return NextResponse.json({ enabled: routine?.status === 'active', exists: Boolean(routine) });
});

/** Look after new mail: on creates the routine and Gmail's new-mail trigger; off removes both. */
export const POST = withUser(async ({ userId, request }) => {
  const body = await readBody(request, z.object({ enabled: z.boolean() }));
  if (!body.ok) return body.response;
  const existing = await getRoutineByTemplate(userId, INBOX_TEMPLATE);

  if (!body.data.enabled) {
    if (existing) {
      const triggerId =
        existing.trigger.kind === 'email' ? existing.trigger.composioTriggerId : undefined;
      if (triggerId) await stopWatching(triggerId).catch(() => {});
      await deleteRoutine(userId, existing.id);
    }
    return NextResponse.json({ enabled: false });
  }

  if (existing?.status === 'active') return NextResponse.json({ enabled: true });
  if (existing) {
    // Paused (by hand, or when Gmail was disconnected): resume it with a fresh watch.
    const resumed = await resumeRoutine(userId, existing.id);
    if (!resumed.ok) return apiError(409, resumed.code, resumed.message);
    return NextResponse.json({ enabled: true });
  }
  const gmail = await getActiveConnection(userId, 'gmail');
  if (!gmail) return apiError(409, 'not_connected:gmail', 'Connect Gmail first.');
  const trigger = await watchInbox(userId, gmail.externalId);
  await insertRoutine({
    userId,
    template: INBOX_TEMPLATE,
    name: ROUTINE_TEMPLATE_INFO.inbox_assistant.name,
    instruction: ROUTINE_TEMPLATE_INFO.inbox_assistant.instruction,
    trigger: { kind: 'email', connectionId: gmail.id, composioTriggerId: trigger.triggerId },
    // Follows the owner's choice in Settings › What your agent may do.
    authority: {},
  });
  return NextResponse.json({
    enabled: true,
    delivery: trigger.type,
    fallbackReason: trigger.fallbackReason,
  });
});
