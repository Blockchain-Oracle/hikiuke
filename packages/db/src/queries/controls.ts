/** Stop everything: the per-user kill flag. The worker reads it before every step. */

import { eq } from 'drizzle-orm';
import { db } from '../client.ts';
import { agentControls, routines } from '../schema.ts';

export async function getControls(userId: string) {
  const [row] = await db.select().from(agentControls).where(eq(agentControls.userId, userId));
  return row ?? { userId, stopped: false, stoppedAt: null, reason: null };
}

/** Sets the flag and pauses every routine. Runs are aborted by the worker (S01). */
export async function stopEverything(userId: string, reason: string) {
  return db.transaction(async (tx) => {
    const now = new Date();
    await tx
      .insert(agentControls)
      .values({ userId, stopped: true, stoppedAt: now, reason })
      .onConflictDoUpdate({
        target: agentControls.userId,
        set: { stopped: true, stoppedAt: now, reason },
      });
    const paused = await tx
      .update(routines)
      .set({ status: 'paused', updatedAt: now })
      .where(eq(routines.userId, userId))
      .returning({ id: routines.id });
    return { stoppedAt: now, routinesPaused: paused.length };
  });
}

/** Clears the flag. Routines come back; stopped runs stay stopped (flows.md §4). */
export async function resumeEverything(userId: string) {
  return db.transaction(async (tx) => {
    await tx
      .update(agentControls)
      .set({ stopped: false, stoppedAt: null, reason: null })
      .where(eq(agentControls.userId, userId));
    const resumed = await tx
      .update(routines)
      .set({ status: 'active', updatedAt: new Date() })
      .where(eq(routines.userId, userId))
      .returning({ id: routines.id });
    return { routinesResumed: resumed.length };
  });
}
