import { receiptHeadline, receiptPeople } from '@hikiuke/core/receipts';
import { describeLength, maskEmail, redactText } from '@hikiuke/core/redact';
import { NextResponse } from 'next/server';
import { apiError, withUser } from '@/lib/api';
import { loadRunDetail } from '@/lib/server/run-detail';

const TRACE_FORMAT = 'hikiuke-trace/1';

/**
 * A run's audit trail, redacted for publishing (traces/): what it saw, decided, called and got
 * back, every policy check and decision, cost and timing. No mail bodies, addresses are masked,
 * and nothing that grants access survives (signed links, tokens, account ids).
 */
export const GET = withUser<{ runId: string }>(async ({ userId, params }) => {
  const detail = await loadRunDetail(userId, params.runId);
  if (!detail)
    return apiError(404, 'not_found', "This run doesn't exist, or it belongs to another account.");
  const { run, events, approvals, questions, results } = detail;
  return NextResponse.json({
    format: TRACE_FORMAT,
    exportedAt: new Date().toISOString(),
    run: {
      id: run.id,
      source: run.source,
      status: run.status,
      request: redactText(run.request),
      triggerSummary: redactText(run.triggerSummary),
      summary: run.summary ? redactText(run.summary) : null,
      stopReason: run.stopReason ? redactText(run.stopReason) : null,
      costMicros: run.costMicros,
      steps: run.stepCount,
      createdAt: run.createdAt,
      startedAt: run.startedAt,
      endedAt: run.endedAt,
    },
    events: events.map((e) => ({
      seq: e.seq,
      at: e.createdAt,
      kind: e.kind,
      tool: typeof e.payload.tool === 'string' ? e.payload.tool : undefined,
      status: typeof e.payload.status === 'string' ? e.payload.status : undefined,
      outcome: typeof e.payload.outcome === 'string' ? e.payload.outcome : undefined,
      flagged: typeof e.payload.flagged === 'boolean' ? e.payload.flagged : undefined,
      text: redactText(String(e.payload.text ?? e.payload.source ?? '')),
      untrusted: e.untrusted,
      costMicros: e.costMicros,
    })),
    approvals: approvals.map((a) => ({
      status: a.status,
      actionKind: a.actionKind,
      people: receiptPeople(a.preview).map(maskEmail),
      headline: redactText(receiptHeadline(a.preview)),
      body: a.preview.type === 'email_reply' ? describeLength(a.preview.body) : undefined,
      basis: redactText(a.basis),
      askReason: a.preview.askReason,
      decidedOn: a.decidedOn,
      createdAt: a.createdAt,
      decidedAt: a.decidedAt,
      outcome: a.status,
    })),
    questions: questions.map((q) => ({
      prompt: redactText(q.prompt),
      status: q.status,
      answer: q.answer ? describeLength(q.answer) : null,
    })),
    results: results.map((r) => ({
      kind: r.kind,
      title: redactText(r.title),
      provider: r.provider,
    })),
  });
});
