/**
 * The append-only audit trail. Every event takes the next sequence number of its run in the same
 * transaction, and a NOTIFY carries only `{ userId, runId, seq }`: listeners read rows from the table,
 * so a missed notification never loses an event (stack-runtime.md §1, Realtime).
 */

import { NOTIFY_CHANNELS, type RunEventNotice } from '@hikiuke/core/queues';
import type { RunEventKind } from '@hikiuke/core/runs';
import { and, asc, eq, gt, sql } from 'drizzle-orm';
import { db } from '../client.ts';
import { runEvents, runs } from '../schema.ts';

export interface NewRunEvent {
  readonly kind: RunEventKind;
  readonly payload: Record<string, unknown>;
  /** True when the payload carries external content (an email, a page, a document). */
  readonly untrusted?: boolean;
  readonly costMicros?: number;
}

type Executor = Pick<typeof db, 'update' | 'insert' | 'execute'>;

/** Appends events inside an existing transaction. Returns the last sequence number written. */
export async function appendEventsIn(
  tx: Executor,
  run: { id: string; userId: string },
  events: readonly NewRunEvent[],
): Promise<number> {
  if (events.length === 0) return 0;
  const addedCost = events.reduce((sum, e) => sum + (e.costMicros ?? 0), 0);
  const [updated] = await tx
    .update(runs)
    .set({
      lastSeq: sql`${runs.lastSeq} + ${events.length}`,
      costMicros: sql`${runs.costMicros} + ${addedCost}`,
    })
    .where(and(eq(runs.id, run.id), eq(runs.userId, run.userId)))
    .returning({ lastSeq: runs.lastSeq });
  if (!updated) throw new Error(`Run ${run.id} not found for its owner`);
  const firstSeq = updated.lastSeq - events.length + 1;
  await tx.insert(runEvents).values(
    events.map((e, i) => ({
      runId: run.id,
      userId: run.userId,
      seq: firstSeq + i,
      kind: e.kind,
      payload: e.payload,
      untrusted: e.untrusted ?? false,
      costMicros: e.costMicros ?? 0,
    })),
  );
  const notice: RunEventNotice = { userId: run.userId, runId: run.id, seq: updated.lastSeq };
  await tx.execute(sql`select pg_notify(${NOTIFY_CHANNELS.runEvents}, ${JSON.stringify(notice)})`);
  return updated.lastSeq;
}

export async function appendEvents(
  run: { id: string; userId: string },
  events: readonly NewRunEvent[],
): Promise<number> {
  return db.transaction((tx) => appendEventsIn(tx, run, events));
}

/** Events after `afterSeq`, oldest first, for the owner only. */
export async function listRunEvents(userId: string, runId: string, afterSeq = 0) {
  return db
    .select()
    .from(runEvents)
    .where(
      and(eq(runEvents.userId, userId), eq(runEvents.runId, runId), gt(runEvents.seq, afterSeq)),
    )
    .orderBy(asc(runEvents.seq));
}

/** Whether a run has any event of this kind (e.g. a flagged instruction, which is sticky). */
export async function runHasEventKind(runId: string, kind: RunEventKind): Promise<boolean> {
  const [row] = await db
    .select({ seq: runEvents.seq })
    .from(runEvents)
    .where(and(eq(runEvents.runId, runId), eq(runEvents.kind, kind)))
    .limit(1);
  return Boolean(row);
}
