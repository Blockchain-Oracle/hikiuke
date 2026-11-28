/** Turns a tool call the policy sent to the owner into an approval row: values, hash, Receipt. */

import { randomUUID } from 'node:crypto';
import { APPROVAL_TTL_MS } from '@hikiuke/core/constants';
import type { NewApproval } from '@hikiuke/db/queries/approvals';
import type { RunContext } from '../context.ts';
import { actionHash, actionRef } from '../hash.ts';
import type { ActionSpec } from './spec.ts';

const BASIS_MAX_CHARS = 280;

export function basisFor(ctx: RunContext): string {
  const words =
    ctx.run.request.length > BASIS_MAX_CHARS
      ? `${ctx.run.request.slice(0, BASIS_MAX_CHARS)}…`
      : ctx.run.request;
  return ctx.run.routineName
    ? `Because your routine "${ctx.run.routineName}" says: ${words}`
    : `Because you asked: "${words}"`;
}

export async function buildApproval<Input extends Record<string, unknown>>(
  spec: ActionSpec<Input>,
  input: Input,
  ctx: RunContext,
  call: { toolCallId: string; sdkApprovalId: string | null; reason: string },
): Promise<NewApproval> {
  const id = randomUUID();
  const preview = await spec.preview(input, ctx, actionRef(id));
  return {
    id,
    runId: ctx.run.id,
    userId: ctx.run.userId,
    toolCallId: call.toolCallId,
    sdkApprovalId: call.sdkApprovalId,
    toolName: spec.toolName,
    actionKind: spec.kind,
    input,
    actionHash: actionHash(spec.toolName, input),
    preview: { ...preview, askReason: call.reason },
    basis: basisFor(ctx),
    status: 'pending',
    expiresAt: new Date(Date.now() + APPROVAL_TTL_MS),
  };
}
