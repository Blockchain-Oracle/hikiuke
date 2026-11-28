/**
 * Approvals: one consequential action bound to its exact values (flows.md §2).
 * Every state change is a compare-and-set on `status`, so two devices deciding at once, or a
 * decision racing the expiry job, can never both win.
 */

import type { ApprovalStatus } from '@hikiuke/core/actions';
import { and, asc, desc, eq, gte, inArray, isNull } from 'drizzle-orm';
import { db } from '../client.ts';
import { approvals, runs } from '../schema.ts';

export type ApprovalRow = typeof approvals.$inferSelect;
export type NewApproval = typeof approvals.$inferInsert;

export async function insertApproval(values: NewApproval) {
  const [row] = await db.insert(approvals).values(values).onConflictDoNothing().returning();
  return row ?? null;
}

export async function getApprovalByToolCall(runId: string, toolCallId: string) {
  const [row] = await db
    .select()
    .from(approvals)
    .where(and(eq(approvals.runId, runId), eq(approvals.toolCallId, toolCallId)));
  return row ?? null;
}

export async function getApproval(userId: string, approvalId: string) {
  const [row] = await db
    .select()
    .from(approvals)
    .where(and(eq(approvals.userId, userId), eq(approvals.id, approvalId)));
  return row ?? null;
}

/** Moves an approval from one status to another; returns null when someone else moved it first. */
export async function transitionApproval(
  approvalId: string,
  from: readonly ApprovalStatus[],
  to: ApprovalStatus,
  extra: Partial<
    Pick<ApprovalRow, 'decidedAt' | 'decidedOn' | 'outcome' | 'input' | 'actionHash' | 'preview'>
  > = {},
) {
  const [row] = await db
    .update(approvals)
    .set({ status: to, ...extra })
    .where(and(eq(approvals.id, approvalId), inArray(approvals.status, [...from])))
    .returning();
  return row ?? null;
}

export async function listRunApprovals(runId: string) {
  return db
    .select()
    .from(approvals)
    .where(eq(approvals.runId, runId))
    .orderBy(asc(approvals.createdAt));
}

/** Decisions made but not yet handed back to the model. */
export async function listUndeliveredDecisions(runId: string) {
  return db
    .select()
    .from(approvals)
    .where(
      and(
        eq(approvals.runId, runId),
        isNull(approvals.deliveredAt),
        inArray(approvals.status, ['approved', 'declined', 'expired', 'not_run']),
      ),
    );
}

export async function markApprovalsDelivered(ids: readonly string[]) {
  if (ids.length === 0) return;
  await db
    .update(approvals)
    .set({ deliveredAt: new Date() })
    .where(inArray(approvals.id, [...ids]));
}

/** A finished action with the same exact values earlier in this run (idempotency across retries). */
export async function findDoneActionInRun(runId: string, actionHash: string) {
  const [row] = await db
    .select()
    .from(approvals)
    .where(
      and(
        eq(approvals.runId, runId),
        eq(approvals.actionHash, actionHash),
        eq(approvals.status, 'done'),
      ),
    );
  return row ?? null;
}

/** Needs you: decisions waiting on the owner, newest first, with the run's one-line summary. */
export async function listApprovalsForUser(userId: string, statuses: readonly ApprovalStatus[]) {
  return db
    .select({
      approval: approvals,
      run: { id: runs.id, triggerSummary: runs.triggerSummary, request: runs.request },
    })
    .from(approvals)
    .innerJoin(runs, eq(runs.id, approvals.runId))
    .where(and(eq(approvals.userId, userId), inArray(approvals.status, [...statuses])))
    .orderBy(desc(approvals.createdAt))
    .limit(100);
}

/** The worker's view of an approval: by id alone, because the job carries no user. */
export async function loadApprovalForWorker(approvalId: string) {
  const [row] = await db.select().from(approvals).where(eq(approvals.id, approvalId));
  return row ?? null;
}

/**
 * The owner's decision, bound to the exact values they saw: the hash they send must still be the
 * approval's hash, or nothing changes (someone edited it, or it was replaced).
 */
export async function decideApproval(
  userId: string,
  approvalId: string,
  decision: 'approved' | 'declined',
  actionHash: string,
  surface: string,
  reason?: string,
) {
  const [row] = await db
    .update(approvals)
    .set({
      status: decision,
      decidedAt: new Date(),
      decidedOn: surface,
      outcome: reason ? { reason } : null,
    })
    .where(
      and(
        eq(approvals.userId, userId),
        eq(approvals.id, approvalId),
        eq(approvals.status, 'pending'),
        eq(approvals.actionHash, actionHash),
      ),
    )
    .returning();
  return row ?? null;
}

/** Undo an Approve inside its window, before the run has picked the decision up. */
export async function undoApproval(userId: string, approvalId: string, notBefore: Date) {
  const [row] = await db
    .update(approvals)
    .set({ status: 'pending', decidedAt: null, decidedOn: null })
    .where(
      and(
        eq(approvals.userId, userId),
        eq(approvals.id, approvalId),
        eq(approvals.status, 'approved'),
        isNull(approvals.deliveredAt),
        gte(approvals.decidedAt, notBefore),
      ),
    )
    .returning();
  return row ?? null;
}

/** Owner edits to a pending approval: new values, new Receipt, new hash, still pending. */
export async function editPendingApproval(
  userId: string,
  approvalId: string,
  values: Pick<ApprovalRow, 'input' | 'preview' | 'actionHash'>,
) {
  const [row] = await db
    .update(approvals)
    .set(values)
    .where(
      and(
        eq(approvals.userId, userId),
        eq(approvals.id, approvalId),
        eq(approvals.status, 'pending'),
      ),
    )
    .returning();
  return row ?? null;
}

/** Decided in the last week (Handled) or lapsed (Expired), newest first. */
export async function listDecidedApprovalsForUser(userId: string, since: Date) {
  return db
    .select({ approval: approvals, run: { id: runs.id, triggerSummary: runs.triggerSummary } })
    .from(approvals)
    .innerJoin(runs, eq(runs.id, approvals.runId))
    .where(
      and(
        eq(approvals.userId, userId),
        inArray(approvals.status, [
          'approved',
          'declined',
          'expired',
          'executing',
          'done',
          'not_run',
          'uncertain',
        ]),
        gte(approvals.createdAt, since),
      ),
    )
    .orderBy(desc(approvals.createdAt))
    .limit(100);
}
