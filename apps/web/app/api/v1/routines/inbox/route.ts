import { DEFAULT_AUTHORITY } from '@hikiuke/core/actions';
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

const INSTRUCTION =
  'A new email arrived. Triage it and handle it the way I would: reply if it needs a reply, and tell me what you did. Leave newsletters, receipts and notifications alone.';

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

  if (existing) return NextResponse.json({ enabled: existing.status === 'active' });
  const gmail = await getActiveConnection(userId, 'gmail');
  if (!gmail) return apiError(409, 'not_connected:gmail', 'Connect Gmail first.');
  const trigger = await watchInbox(userId, gmail.externalId);
  await insertRoutine({
    userId,
    template: INBOX_TEMPLATE,
    name: 'Look after new mail',
    instruction: INSTRUCTION,
    trigger: { kind: 'email', connectionId: gmail.id, composioTriggerId: trigger.triggerId },
    authority: { send_email: DEFAULT_AUTHORITY.send_email },
  });
  return NextResponse.json({
    enabled: true,
    delivery: trigger.type,
    fallbackReason: trigger.fallbackReason,
  });
});
