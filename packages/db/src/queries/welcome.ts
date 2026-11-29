/**
 * First run (flows.md §11). A brand-new account is walked through what to look after, what to
 * connect and how much the agent may do alone. Anyone who has already started (a run, a routine
 * or a connection) is never forced through it.
 */

import { and, eq } from 'drizzle-orm';
import { db } from '../client.ts';
import { connections, routines, runs, userSettings } from '../schema.ts';
import { getSettings } from './settings.ts';

async function hasStarted(userId: string): Promise<boolean> {
  const [run, routine, connection] = await Promise.all([
    db.select({ id: runs.id }).from(runs).where(eq(runs.userId, userId)).limit(1),
    db.select({ id: routines.id }).from(routines).where(eq(routines.userId, userId)).limit(1),
    db
      .select({ id: connections.id })
      .from(connections)
      .where(and(eq(connections.userId, userId), eq(connections.status, 'active')))
      .limit(1),
  ]);
  return run.length + routine.length + connection.length > 0;
}

export async function needsWelcome(userId: string): Promise<boolean> {
  const settings = await getSettings(userId);
  if (settings?.onboardedAt) return false;
  return !(await hasStarted(userId));
}

/** Finished or skipped: either way Home is where they go from now on. */
export async function markWelcomed(userId: string): Promise<void> {
  const onboardedAt = new Date();
  await db
    .insert(userSettings)
    .values({ userId, onboardedAt })
    .onConflictDoUpdate({ target: userSettings.userId, set: { onboardedAt } });
}
