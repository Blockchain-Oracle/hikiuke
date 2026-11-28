/**
 * The only path by which a consequential action happens (flows.md §2). It runs the owner-approved
 * values (which may be edited), never the model's copy; checks the hash, expiry and live policy
 * again; claims the approval so it runs once; and records done, not_run or uncertain.
 */

import { randomUUID } from 'node:crypto';
import { APPROVAL_TTL_MS } from '@hikiuke/core/constants';
import {
  type ApprovalRow,
  findDoneActionInRun,
  getApprovalByToolCall,
  insertApproval,
  transitionApproval,
} from '@hikiuke/db/queries/approvals';
import { insertResult } from '@hikiuke/db/queries/results';
import { ComposioToolError } from '@hikiuke/integrations/composio';
import type { RunContext } from '../context.ts';
import { actionHash, actionRef } from '../hash.ts';
import { decideAction } from './decide.ts';
import { basisFor } from './proposal.ts';
import type { ActionSpec } from './spec.ts';

async function approvedByRule<Input extends Record<string, unknown>>(
  spec: ActionSpec<Input>,
  input: Input,
  ctx: RunContext,
  toolCallId: string,
): Promise<ApprovalRow | string> {
  const decision = await decideAction(spec, input, ctx);
  if (decision.outcome !== 'alone') {
    return decision.outcome === 'blocked' ? decision.reason : 'It needs your approval first.';
  }
  const id = randomUUID();
  const now = new Date();
  const row = await insertApproval({
    id,
    runId: ctx.run.id,
    userId: ctx.run.userId,
    toolCallId,
    toolName: spec.toolName,
    actionKind: spec.kind,
    input,
    actionHash: actionHash(spec.toolName, input),
    preview: await spec.preview(input, ctx, actionRef(id)),
    basis: basisFor(ctx),
    status: 'approved',
    decidedAt: now,
    decidedOn: 'rule',
    deliveredAt: now,
    expiresAt: new Date(now.getTime() + APPROVAL_TTL_MS),
  });
  return row ?? 'Could not record the action.';
}

async function notRun(
  row: ApprovalRow,
  ctx: RunContext,
  reason: string,
  from: ApprovalRow['status'][],
) {
  await transitionApproval(row.id, from, 'not_run', { outcome: { reason } });
  await ctx.record({
    kind: 'approval',
    payload: { approvalId: row.id, status: 'not_run', text: `Didn't do it: ${reason}` },
  });
  return `Not done: ${reason}`;
}

/** Tells the model who decided, so its summary never claims the owner wasn't asked. */
function decisionNote(
  row: ApprovalRow,
  modelInput: Record<string, unknown>,
  toolName: string,
): string {
  if (row.decidedOn === 'rule') return "Done on its own, as your owner's settings allow. ";
  const edited = actionHash(toolName, modelInput) !== row.actionHash;
  return edited
    ? `Your owner edited it, then approved it on ${row.decidedOn}. What went out: ${JSON.stringify(row.input)}. `
    : `Your owner approved it on ${row.decidedOn}. `;
}

export async function executeAction<Input extends Record<string, unknown>>(
  spec: ActionSpec<Input>,
  modelInput: Input,
  toolCallId: string,
  ctx: RunContext,
): Promise<string> {
  let row = await getApprovalByToolCall(ctx.run.id, toolCallId);
  if (!row) {
    const created = await approvedByRule(spec, modelInput, ctx, toolCallId);
    if (typeof created === 'string') return `Not done: ${created}`;
    row = created;
  }
  if (row.status === 'done') return 'Already done.';
  if (row.status !== 'approved') return `Not done: the request is ${row.status.replace('_', ' ')}.`;

  const input = row.input as Input;
  if (row.expiresAt.getTime() < Date.now()) {
    await transitionApproval(row.id, ['approved'], 'expired');
    return 'Not done: the approval expired before it could run.';
  }
  if (actionHash(spec.toolName, input) !== row.actionHash) {
    return notRun(row, ctx, 'the values changed after they were approved', ['approved']);
  }
  const duplicate = await findDoneActionInRun(ctx.run.id, row.actionHash);
  if (duplicate && duplicate.id !== row.id) {
    await transitionApproval(row.id, ['approved'], 'done', {
      outcome: { duplicateOf: duplicate.id },
    });
    return 'Already done earlier in this job; not sending it twice.';
  }
  const recheck = await decideAction(spec, input, ctx);
  if (recheck.outcome === 'blocked') return notRun(row, ctx, recheck.reason, ['approved']);

  const claimed = await transitionApproval(row.id, ['approved'], 'executing');
  if (!claimed) return 'Already being handled.';
  const ref = actionRef(row.id);
  await ctx.record({
    kind: 'approval',
    payload: { approvalId: row.id, status: 'executing', text: 'Doing it now' },
  });

  try {
    const performed = await spec.perform(input, ctx, ref, row.preview);
    await transitionApproval(row.id, ['executing'], 'done', { outcome: performed.outcome });
    if (performed.result) {
      await insertResult({
        runId: ctx.run.id,
        userId: ctx.run.userId,
        ...performed.result,
        data: performed.outcome,
      });
    }
    await ctx.record({
      kind: 'approval',
      payload: { approvalId: row.id, status: 'done', text: performed.modelText },
    });
    return `${decisionNote(row, modelInput, spec.toolName)}${performed.modelText}`;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (error instanceof ComposioToolError && error.kind === 'unknown') {
      await transitionApproval(row.id, ['executing'], 'uncertain', { outcome: { error: message } });
      await ctx.enqueueReconcile(row.id);
      await ctx.record({
        kind: 'approval',
        payload: {
          approvalId: row.id,
          status: 'uncertain',
          text: 'Not sure it went through. Checking before anything is retried.',
        },
      });
      return 'Unclear whether it went through. Hikiuke is checking the destination; do not retry.';
    }
    return notRun(row, ctx, message, ['executing']);
  }
}
