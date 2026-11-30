/** Turns a tool call the policy sent to the owner into an approval row: values, hash, Receipt. */

import { randomUUID } from 'node:crypto';
import { ATTACHMENTS_ONLY_TEXT, ownerMessage } from '@hikiuke/core/attachments';
import { APPROVAL_TTL_MS } from '@hikiuke/core/constants';
import type { NewApproval } from '@hikiuke/db/queries/approvals';
import type { RunContext } from '../context.ts';
import { actionHash, actionRef } from '../hash.ts';
import type { ActionSpec } from './spec.ts';

const BASIS_MAX_CHARS = 280;

/** Why the agent is asking, in the owner's words (files they attached are named, never keyed). */
export function basisFor(ctx: RunContext): string {
  const { text, attachments } = ownerMessage(ctx.run.request);
  const words = text.length > BASIS_MAX_CHARS ? `${text.slice(0, BASIS_MAX_CHARS)}…` : text;
  const names = attachments.map((a) => a.name).join(', ');
  if (ctx.run.routineName) return `Because your routine "${ctx.run.routineName}" says: ${words}`;
  if (names && text === ATTACHMENTS_ONLY_TEXT) return `Because you sent ${names}`;
  return `Because you asked: "${words}"${names ? ` (with ${names})` : ''}`;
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
