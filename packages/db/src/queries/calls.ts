/** Scheduled phone calls (core/calls.ts): the owner's own, dialled by the worker at their time. */

import type { ScheduledCallStatus } from '@hikiuke/core/calls';
import { and, asc, eq, gte, inArray, sql } from 'drizzle-orm';
import { db } from '../client.ts';
import { scheduledCalls } from '../schema.ts';

export type ScheduledCallRow = typeof scheduledCalls.$inferSelect;

export async function insertScheduledCall(values: {
  userId: string;
  threadId: string | null;
  runId: string | null;
  at: Date;
  topic: string;
  status: ScheduledCallStatus;
}): Promise<ScheduledCallRow> {
  const [row] = await db.insert(scheduledCalls).values(values).returning();
  if (!row) throw new Error('scheduled call insert returned nothing');
  return row;
}

export async function getScheduledCall(userId: string, callId: string) {
  const [row] = await db
    .select()
    .from(scheduledCalls)
    .where(and(eq(scheduledCalls.userId, userId), eq(scheduledCalls.id, callId)));
  return row ?? null;
}

/** For the worker, which only has the id from its queue. */
export async function getScheduledCallById(callId: string) {
  const [row] = await db.select().from(scheduledCalls).where(eq(scheduledCalls.id, callId));
  return row ?? null;
}

export async function listThreadCalls(userId: string, threadId: string) {
  return db
    .select()
    .from(scheduledCalls)
    .where(and(eq(scheduledCalls.userId, userId), eq(scheduledCalls.threadId, threadId)))
    .orderBy(asc(scheduledCalls.createdAt));
}

export async function updateScheduledCall(
  callId: string,
  change: Partial<
    Pick<ScheduledCallRow, 'at' | 'status' | 'conversationId' | 'noteId' | 'outcome' | 'topic'>
  > & { bumpVersion?: boolean },
): Promise<ScheduledCallRow | null> {
  const { bumpVersion, ...values } = change;
  const [row] = await db
    .update(scheduledCalls)
    .set({
      ...values,
      updatedAt: new Date(),
      ...(bumpVersion ? { version: sql`${scheduledCalls.version} + 1` } : {}),
    })
    .where(eq(scheduledCalls.id, callId))
    .returning();
  return row ?? null;
}

/** Calls that actually rang since a moment, for the daily ceiling. */
export async function countCallsPlacedSince(userId: string, since: Date): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(scheduledCalls)
    .where(
      and(
        eq(scheduledCalls.userId, userId),
        inArray(scheduledCalls.status, ['calling', 'done', 'missed']),
        gte(scheduledCalls.updatedAt, since),
      ),
    );
  return row?.n ?? 0;
}
