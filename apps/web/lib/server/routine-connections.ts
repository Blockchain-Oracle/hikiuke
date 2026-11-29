import 'server-only';

import type { AccountProvider } from '@hikiuke/core/providers';
import { PROVIDER_NAME } from '@hikiuke/core/providers';
import {
  ROUTINE_TEMPLATE_INFO,
  ROUTINE_TEMPLATES,
  type RoutineTemplate,
} from '@hikiuke/core/routines';
import { getActiveConnection } from '@hikiuke/db/queries/connections';
import {
  getRoutine,
  listRoutines,
  setRoutineStatus,
  setRoutineTrigger,
} from '@hikiuke/db/queries/routines';
import { stopWatching, watchInbox } from '@hikiuke/integrations/composio-triggers';

type RoutineRow = Awaited<ReturnType<typeof listRoutines>>[number];

export interface RoutineRef {
  readonly id: string;
  readonly name: string;
}

function isTemplate(value: string): value is RoutineTemplate {
  return ROUTINE_TEMPLATES.includes(value as RoutineTemplate);
}

/** The accounts a routine can't run without. */
export function routineNeeds(routine: Pick<RoutineRow, 'template' | 'trigger'>): AccountProvider[] {
  const needs = new Set<AccountProvider>(
    isTemplate(routine.template) ? ROUTINE_TEMPLATE_INFO[routine.template].needs : [],
  );
  if (routine.trigger.kind === 'email') needs.add('gmail');
  return [...needs];
}

/** Active routines that use this account, for "these pause if you disconnect". */
export async function routinesUsing(
  userId: string,
  provider: AccountProvider,
): Promise<RoutineRef[]> {
  const rows = await listRoutines(userId);
  return rows
    .filter((r) => r.status === 'active' && routineNeeds(r).includes(provider))
    .map((r) => ({ id: r.id, name: r.name }));
}

/** Paused routines that are waiting for this account to come back. */
export async function routinesWaitingFor(
  userId: string,
  provider: AccountProvider,
): Promise<RoutineRef[]> {
  const rows = await listRoutines(userId);
  return rows
    .filter((r) => r.status === 'paused' && routineNeeds(r).includes(provider))
    .map((r) => ({ id: r.id, name: r.name }));
}

/**
 * After an account is disconnected. With another account of the same kind still connected, routines
 * keep running and a new-mail watch moves to that account. Otherwise every routine that needs it
 * pauses, so nothing runs half-blind; Gmail's watch belonged to the old account and is stopped.
 * Returns what was paused.
 */
export async function afterDisconnect(
  userId: string,
  disconnected: { id: string; provider: AccountProvider },
): Promise<RoutineRef[]> {
  const rows = (await listRoutines(userId)).filter(
    (r) => r.status === 'active' && routineNeeds(r).includes(disconnected.provider),
  );
  const stillConnected = await getActiveConnection(userId, disconnected.provider);
  const paused: RoutineRef[] = [];
  for (const routine of rows) {
    const watchedOld =
      routine.trigger.kind === 'email' && routine.trigger.connectionId === disconnected.id;
    if (
      routine.trigger.kind === 'email' &&
      routine.trigger.composioTriggerId &&
      (watchedOld || !stillConnected)
    ) {
      await stopWatching(routine.trigger.composioTriggerId).catch(() => {});
      await setRoutineTrigger(userId, routine.id, { kind: 'email' });
    }
    if (stillConnected) {
      if (watchedOld) await resumeRoutine(userId, routine.id);
      continue;
    }
    await setRoutineStatus(userId, routine.id, 'paused');
    paused.push({ id: routine.id, name: routine.name });
  }
  return paused;
}

export type ResumeOutcome =
  | { readonly ok: true }
  | { readonly ok: false; readonly code: string; readonly message: string };

/**
 * Resume only when every account the routine needs is connected. A new-mail routine gets a fresh
 * watch on the account that is connected now, which may not be the one it started with.
 */
export async function resumeRoutine(userId: string, routineId: string): Promise<ResumeOutcome> {
  const routine = await getRoutine(userId, routineId).catch(() => null);
  if (!routine) {
    return {
      ok: false,
      code: 'not_found',
      message: "This routine doesn't exist, or it belongs to another account.",
    };
  }
  for (const provider of routineNeeds(routine)) {
    if (!(await getActiveConnection(userId, provider))) {
      return {
        ok: false,
        code: `not_connected:${provider}`,
        message: `Connect ${PROVIDER_NAME[provider]} first, then resume this routine.`,
      };
    }
  }
  if (routine.trigger.kind === 'email') {
    const gmail = await getActiveConnection(userId, 'gmail');
    const current = routine.trigger;
    if (gmail && (current.connectionId !== gmail.id || !current.composioTriggerId)) {
      const watch = await watchInbox(userId, gmail.externalId);
      await setRoutineTrigger(userId, routine.id, {
        ...current,
        connectionId: gmail.id,
        composioTriggerId: watch.triggerId,
      });
    }
  }
  await setRoutineStatus(userId, routine.id, 'active');
  return { ok: true };
}
