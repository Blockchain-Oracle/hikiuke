/** Routines: standing jobs started by a trigger (S01 has one: look after new mail). */

import { and, eq, sql } from 'drizzle-orm';
import { db } from '../client.ts';
import { routines, triggerInbox } from '../schema.ts';

export const INBOX_TEMPLATE = 'inbox_assistant';

export async function getRoutineByTemplate(userId: string, template: string) {
  const [row] = await db
    .select()
    .from(routines)
    .where(and(eq(routines.userId, userId), eq(routines.template, template)));
  return row ?? null;
}

export async function insertRoutine(values: typeof routines.$inferInsert) {
  const [row] = await db.insert(routines).values(values).returning();
  return row;
}

export async function deleteRoutine(userId: string, routineId: string) {
  await db.delete(routines).where(and(eq(routines.userId, userId), eq(routines.id, routineId)));
}

/**
 * Records a webhook delivery; false if it was already seen. Delivery is at least once, so this
 * runs before anything starts (integrations/composio.md § Dedupe).
 */
export async function claimDelivery(source: string, deliveryId: string): Promise<boolean> {
  const inserted = await db
    .insert(triggerInbox)
    .values({ source, deliveryId })
    .onConflictDoNothing()
    .returning({ id: triggerInbox.deliveryId });
  return inserted.length > 0;
}

export async function getRoutine(userId: string, routineId: string) {
  const [row] = await db
    .select()
    .from(routines)
    .where(and(eq(routines.userId, userId), eq(routines.id, routineId)));
  return row ?? null;
}

/** Routines stop overriding this kind, so the owner's choice in Settings applies to them. */
export async function clearRoutineAuthority(userId: string, kind: string) {
  await db
    .update(routines)
    .set({ authority: sql`${routines.authority} - ${kind}` })
    .where(eq(routines.userId, userId));
}
