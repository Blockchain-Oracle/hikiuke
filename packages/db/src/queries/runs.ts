import { ACTIVITY_PAGE_SIZE } from '@hikiuke/core/constants';
import { and, desc, eq, lt } from 'drizzle-orm';
import { db } from '../client.ts';
import { runs } from '../schema.ts';

export async function getRun(userId: string, runId: string) {
  const [row] = await db
    .select()
    .from(runs)
    .where(and(eq(runs.userId, userId), eq(runs.id, runId)));
  return row ?? null;
}

/** Activity, newest first, paged by created_at. */
export async function listRuns(userId: string, before?: Date) {
  return db
    .select({
      id: runs.id,
      source: runs.source,
      triggerSummary: runs.triggerSummary,
      status: runs.status,
      costMicros: runs.costMicros,
      createdAt: runs.createdAt,
      endedAt: runs.endedAt,
    })
    .from(runs)
    .where(
      before ? and(eq(runs.userId, userId), lt(runs.createdAt, before)) : eq(runs.userId, userId),
    )
    .orderBy(desc(runs.createdAt))
    .limit(ACTIVITY_PAGE_SIZE);
}
