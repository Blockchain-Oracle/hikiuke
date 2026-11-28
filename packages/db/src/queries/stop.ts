/**
 * Stop (one run) and the run half of Stop everything (flows.md §4). In one transaction: active runs
 * become `stopping`, waiting approvals are cancelled, open questions close, and a NOTIFY tells every
 * worker to abort in-flight model calls and tools now. The worker then marks them `stopped`.
 */

import { type KillNotice, NOTIFY_CHANNELS } from '@hikiuke/core/queues';
import { ACTIVE_RUN_STATUSES } from '@hikiuke/core/runs';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../client.ts';
import { approvals, questions, runs } from '../schema.ts';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export interface StopReceipt {
  readonly runIds: readonly string[];
  readonly approvalsCancelled: number;
  readonly questionsClosed: number;
}

export async function requestStopIn(
  tx: Tx,
  userId: string,
  reason: string,
  runId?: string,
): Promise<StopReceipt> {
  const scope = runId ? and(eq(runs.userId, userId), eq(runs.id, runId)) : eq(runs.userId, userId);
  const stopped = await tx
    .update(runs)
    .set({ status: 'stopping', stopReason: reason })
    .where(and(scope, inArray(runs.status, [...ACTIVE_RUN_STATUSES])))
    .returning({ id: runs.id });
  const runIds = stopped.map((r) => r.id);
  let approvalsCancelled = 0;
  let questionsClosed = 0;
  if (runIds.length > 0) {
    const cancelled = await tx
      .update(approvals)
      .set({ status: 'not_run', outcome: { reason }, decidedAt: new Date(), decidedOn: 'stop' })
      .where(
        and(inArray(approvals.runId, runIds), inArray(approvals.status, ['pending', 'approved'])),
      )
      .returning({ id: approvals.id });
    const closed = await tx
      .update(questions)
      .set({ status: 'expired' })
      .where(and(inArray(questions.runId, runIds), eq(questions.status, 'open')))
      .returning({ id: questions.id });
    approvalsCancelled = cancelled.length;
    questionsClosed = closed.length;
  }
  const notice: KillNotice = runId ? { userId, runId } : { userId };
  await tx.execute(sql`select pg_notify(${NOTIFY_CHANNELS.kill}, ${JSON.stringify(notice)})`);
  return { runIds, approvalsCancelled, questionsClosed };
}

export async function requestStop(userId: string, reason: string, runId?: string) {
  return db.transaction((tx) => requestStopIn(tx, userId, reason, runId));
}
