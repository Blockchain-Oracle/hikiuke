import { ACTIVITY_PAGE_SIZE } from '@hikiuke/core/constants';
import { ACTIVE_RUN_STATUSES, type RunSource, type RunStatus } from '@hikiuke/core/runs';
import { and, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import { db } from '../client.ts';
import { runs } from '../schema.ts';
import { threadForNewRun, touchThread } from './threads.ts';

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

/**
 * Starts a run for the owner, in the thread given or a new one (messenger.md §3). The caller
 * enqueues `run.advance`; the sweeper catches a lost send.
 */
export async function createRun(values: {
  userId: string;
  source: RunSource;
  request: string;
  triggerSummary: string;
  routineId?: string | null;
  threadId?: string | null;
}) {
  const threadId = values.threadId ?? (await threadForNewRun(values)).id;
  const [row] = await db
    .insert(runs)
    .values({ ...values, threadId })
    .returning();
  if (!row) throw new Error('Could not create the run');
  await touchThread(threadId);
  return row;
}

/** The runs of one thread that are still working, so a follow-up can reach them. */
export async function listActiveThreadRuns(userId: string, threadId: string) {
  return db
    .select({ id: runs.id, status: runs.status })
    .from(runs)
    .where(
      and(
        eq(runs.userId, userId),
        eq(runs.threadId, threadId),
        inArray(runs.status, [...ACTIVE_RUN_STATUSES]),
      ),
    );
}

/** The worker's view of a run: by id alone, because the job carries no user. */
export async function loadRunForWorker(runId: string) {
  const [row] = await db.select().from(runs).where(eq(runs.id, runId));
  return row ?? null;
}

export async function updateRun(
  runId: string,
  values: Partial<
    Pick<
      typeof runs.$inferInsert,
      'status' | 'messages' | 'stopReason' | 'summary' | 'stepCount' | 'startedAt' | 'endedAt'
    >
  >,
) {
  const [row] = await db.update(runs).set(values).where(eq(runs.id, runId)).returning();
  return row ?? null;
}

/** Moves a run between statuses only if it is still in one of `from` (compare-and-set). */
export async function transitionRun(
  runId: string,
  from: readonly RunStatus[],
  to: RunStatus,
  extra: Partial<Pick<typeof runs.$inferInsert, 'stopReason' | 'endedAt' | 'summary'>> = {},
) {
  const [row] = await db
    .update(runs)
    .set({ status: to, ...extra })
    .where(and(eq(runs.id, runId), inArray(runs.status, [...from])))
    .returning();
  return row ?? null;
}

/** Active runs of one owner (Stop everything) or queued runs that may have lost their job (sweep). */
export async function listActiveRuns(userId: string) {
  return db
    .select({ id: runs.id, status: runs.status })
    .from(runs)
    .where(and(eq(runs.userId, userId), inArray(runs.status, [...ACTIVE_RUN_STATUSES])));
}

export async function listStaleQueuedRuns(olderThan: Date) {
  return db
    .select({ id: runs.id })
    .from(runs)
    .where(and(inArray(runs.status, ['queued', 'stopping']), lt(runs.createdAt, olderThan)));
}

/** Jobs the agent opened from one run (start_thread), for its per-run limit. */
export async function countRunsOpenedFrom(userId: string, parentRunId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(runs)
    .where(
      and(
        eq(runs.userId, userId),
        eq(runs.source, 'agent'),
        sql`position(${`(run ${parentRunId})`} in ${runs.request}) > 0`,
      ),
    );
  return row?.n ?? 0;
}
