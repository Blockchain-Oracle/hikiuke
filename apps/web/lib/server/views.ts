/** Rows to API views: only the fields clients need, never the model conversation or user ids. */

import 'server-only';

import type { ApprovalRow } from '@hikiuke/db/queries/approvals';
import type { listRunQuestions } from '@hikiuke/db/queries/questions';
import type { getRun } from '@hikiuke/db/queries/runs';

type RunRow = NonNullable<Awaited<ReturnType<typeof getRun>>>;
type QuestionRow = Awaited<ReturnType<typeof listRunQuestions>>[number];

export function runView(run: RunRow) {
  return {
    id: run.id,
    source: run.source,
    request: run.request,
    triggerSummary: run.triggerSummary,
    status: run.status,
    summary: run.summary,
    stopReason: run.stopReason,
    costMicros: run.costMicros,
    stepCount: run.stepCount,
    createdAt: run.createdAt,
    startedAt: run.startedAt,
    endedAt: run.endedAt,
  };
}

export function approvalView(a: ApprovalRow) {
  return {
    id: a.id,
    runId: a.runId,
    status: a.status,
    actionKind: a.actionKind,
    preview: a.preview,
    actionHash: a.actionHash,
    basis: a.basis,
    expiresAt: a.expiresAt,
    decidedAt: a.decidedAt,
    decidedOn: a.decidedOn,
    deliveredAt: a.deliveredAt,
    outcome: a.outcome,
    createdAt: a.createdAt,
  };
}

export function questionView(q: QuestionRow) {
  return {
    id: q.id,
    runId: q.runId,
    prompt: q.prompt,
    answer: q.answer,
    status: q.status,
    createdAt: q.createdAt,
  };
}
