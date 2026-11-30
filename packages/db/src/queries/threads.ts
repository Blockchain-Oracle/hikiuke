/**
 * Threads (messenger.md §3–§5). The list is read in one query with each thread's latest run, what
 * waits on the owner and the latest step, so the left panel paints without a request per row.
 */

import {
  AGENT_THREAD_TITLE,
  type ThreadAvatar,
  type ThreadKind,
  threadAvatarFor,
  threadTitleFrom,
} from '@hikiuke/core/threads';
import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import { db } from '../client.ts';
import { routines, runs, threads } from '../schema.ts';

/** Enough for every thread a person keeps; older ones stay reachable through search. */
const THREAD_LIST_LIMIT = 300;
/** A thread page shows its latest runs; older ones load on scroll. */
export const THREAD_RUNS_LIMIT = 20;

export type ThreadRow = typeof threads.$inferSelect;

/** The agent's own thread; every user has exactly one, created on first need. */
export async function ensureAgentThread(userId: string): Promise<ThreadRow> {
  const [existing] = await db
    .select()
    .from(threads)
    .where(and(eq(threads.userId, userId), eq(threads.kind, 'agent')))
    .limit(1);
  if (existing) return existing;
  const [created] = await db
    .insert(threads)
    .values({
      userId,
      kind: 'agent',
      title: AGENT_THREAD_TITLE,
      avatar: 'hikiuke',
      pinnedAt: new Date(),
    })
    .returning();
  if (!created) throw new Error('Could not create the agent thread');
  return created;
}

export async function createThread(values: {
  userId: string;
  kind: ThreadKind;
  title: string;
  avatar?: ThreadAvatar;
  routineId?: string | null;
}): Promise<ThreadRow> {
  const [row] = await db
    .insert(threads)
    .values({ ...values, title: threadTitleFrom(values.title) })
    .returning();
  if (!row) throw new Error('Could not create the thread');
  return row;
}

/** A routine's channel, created the first time the routine posts into it. */
export async function ensureRoutineChannel(userId: string, routineId: string): Promise<ThreadRow> {
  const [existing] = await db
    .select()
    .from(threads)
    .where(
      and(
        eq(threads.userId, userId),
        eq(threads.kind, 'routine'),
        eq(threads.routineId, routineId),
      ),
    )
    .limit(1);
  if (existing) return existing;
  const [routine] = await db
    .select({ name: routines.name, trigger: routines.trigger })
    .from(routines)
    .where(and(eq(routines.userId, userId), eq(routines.id, routineId)));
  const triggerKind = routine?.trigger.kind;
  const avatar: ThreadAvatar =
    triggerKind === 'pull_request' || triggerKind === 'check_failed'
      ? 'github'
      : triggerKind === 'email'
        ? 'gmail'
        : 'hikiuke';
  return createThread({
    userId,
    kind: 'routine',
    title: routine?.name ?? 'Routine',
    avatar,
    routineId,
  });
}

/**
 * Where a new run belongs when the caller didn't say: scheduled routine runs post into the
 * routine's channel; a routine reacting to an item (an email, a PR) and every hand-over open a
 * thread of their own.
 */
export async function threadForNewRun(values: {
  userId: string;
  source: string;
  request: string;
  triggerSummary: string;
  routineId?: string | null;
}): Promise<ThreadRow> {
  if (values.routineId) {
    const [routine] = await db
      .select({ trigger: routines.trigger })
      .from(routines)
      .where(and(eq(routines.userId, values.userId), eq(routines.id, values.routineId)));
    const kind = routine?.trigger.kind;
    if (kind === 'schedule' || kind === 'once') {
      return ensureRoutineChannel(values.userId, values.routineId);
    }
  }
  return createThread({
    userId: values.userId,
    kind: 'job',
    title: values.triggerSummary,
    avatar: threadAvatarFor(`${values.triggerSummary} ${values.request}`, values.source),
    routineId: values.routineId ?? null,
  });
}

/** Moves a thread to the top of the list and unarchives it, because something new happened. */
export async function touchThread(threadId: string) {
  await db
    .update(threads)
    .set({ lastActivityAt: new Date(), archivedAt: null })
    .where(eq(threads.id, threadId));
}

export interface ThreadListRow {
  id: string;
  kind: ThreadKind;
  title: string;
  avatar: ThreadAvatar;
  routineId: string | null;
  pinnedAt: Date | null;
  muted: boolean;
  archivedAt: Date | null;
  lastActivityAt: Date;
  lastReadAt: Date | null;
  runId: string | null;
  runStatus: string | null;
  runSource: string | null;
  runRequest: string | null;
  runTrigger: string | null;
  runSummary: string | null;
  runStopReason: string | null;
  runCreatedAt: Date | null;
  runEndedAt: Date | null;
  latestStep: string | null;
  waiting: number;
  active: number;
  runCount: number;
  latestNote: string | null;
}

/** The thread list: every thread with its latest run, what waits on the owner and the latest step. */
export async function listThreads(
  userId: string,
  options: { archived?: boolean } = {},
): Promise<ThreadListRow[]> {
  const archivedFilter = options.archived
    ? sql`t.archived_at IS NOT NULL`
    : sql`t.archived_at IS NULL`;
  const result = await db.execute(sql`
    SELECT
      t.id, t.kind, t.title, t.avatar, t.routine_id AS "routineId", t.pinned_at AS "pinnedAt",
      t.muted, t.archived_at AS "archivedAt", t.last_read_at AS "lastReadAt",
      GREATEST(t.last_activity_at, lr.created_at, lr.ended_at, ln.created_at) AS "lastActivityAt",
      lr.id AS "runId", lr.status AS "runStatus", lr.source AS "runSource",
      lr.request AS "runRequest", lr.trigger_summary AS "runTrigger", lr.summary AS "runSummary",
      lr.stop_reason AS "runStopReason", lr.created_at AS "runCreatedAt", lr.ended_at AS "runEndedAt",
      (SELECT e.payload->>'text' FROM run_events e
        WHERE e.run_id = lr.id AND e.kind IN ('decided', 'status', 'called')
          -- "Next: browser_open" is the engine's note to itself, not a step a person reads.
          AND coalesce(e.payload->>'text', '') NOT LIKE 'Next:%'
        ORDER BY e.seq DESC LIMIT 1) AS "latestStep",
      (SELECT count(*)::int FROM approvals a JOIN runs r ON r.id = a.run_id
        WHERE r.thread_id = t.id AND a.status = 'pending')
      + (SELECT count(*)::int FROM questions q JOIN runs r ON r.id = q.run_id
        WHERE r.thread_id = t.id AND q.status = 'open') AS waiting,
      (SELECT count(*)::int FROM runs r
        WHERE r.thread_id = t.id AND r.status IN ('queued', 'running', 'unknown', 'stopping')) AS active,
      (SELECT count(*)::int FROM runs r WHERE r.thread_id = t.id) AS "runCount",
      ln.body AS "latestNote"
    FROM threads t
    LEFT JOIN LATERAL (
      SELECT * FROM runs r WHERE r.thread_id = t.id ORDER BY r.created_at DESC LIMIT 1
    ) lr ON true
    LEFT JOIN LATERAL (
      SELECT n.body, n.created_at FROM agent_notes n
      WHERE t.kind = 'agent' AND n.user_id = t.user_id ORDER BY n.created_at DESC LIMIT 1
    ) ln ON true
    WHERE t.user_id = ${userId} AND ${archivedFilter}
    ORDER BY (t.kind = 'agent') DESC, t.pinned_at DESC NULLS LAST, "lastActivityAt" DESC
    LIMIT ${THREAD_LIST_LIMIT}
  `);
  return result.rows as unknown as ThreadListRow[];
}

export async function getThread(userId: string, threadId: string): Promise<ThreadRow | null> {
  const [row] = await db
    .select()
    .from(threads)
    .where(and(eq(threads.userId, userId), eq(threads.id, threadId)));
  return row ?? null;
}

/** A thread's latest runs, oldest first, as the conversation reads. */
export async function listThreadRuns(userId: string, threadId: string) {
  const rows = await db
    .select()
    .from(runs)
    .where(and(eq(runs.userId, userId), eq(runs.threadId, threadId)))
    .orderBy(desc(runs.createdAt))
    .limit(THREAD_RUNS_LIMIT);
  return rows.reverse();
}

export async function updateThread(
  userId: string,
  threadId: string,
  values: Partial<
    Pick<typeof threads.$inferInsert, 'title' | 'pinnedAt' | 'muted' | 'archivedAt' | 'lastReadAt'>
  >,
) {
  const [row] = await db
    .update(threads)
    .set(values)
    .where(and(eq(threads.userId, userId), eq(threads.id, threadId)))
    .returning();
  return row ?? null;
}

/** Deletes a job or routine thread with its runs and their audit trail. The agent thread stays. */
export async function deleteThread(userId: string, threadId: string) {
  return db.transaction(async (tx) => {
    await tx.delete(runs).where(and(eq(runs.userId, userId), eq(runs.threadId, threadId)));
    const deleted = await tx
      .delete(threads)
      .where(
        and(eq(threads.userId, userId), eq(threads.id, threadId), sql`${threads.kind} <> 'agent'`),
      )
      .returning({ id: threads.id });
    return deleted.length > 0;
  });
}

/** Threads of one routine (its channel and the job threads it opened), newest first. */
export async function listRoutineThreads(userId: string, routineId: string) {
  return db
    .select()
    .from(threads)
    .where(
      and(eq(threads.userId, userId), eq(threads.routineId, routineId), isNull(threads.archivedAt)),
    )
    .orderBy(asc(threads.kind), desc(threads.lastActivityAt));
}
