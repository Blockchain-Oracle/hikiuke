import type { ActionKind } from '@hikiuke/core/actions';
import { SEND_UNDO_WINDOW_MS } from '@hikiuke/core/constants';
import { decideApproval, getApproval } from '@hikiuke/db/queries/approvals';
import { appendEvents } from '@hikiuke/db/queries/events';
import { enqueueNotify, getSender } from '@hikiuke/db/queue';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError, readBody, withUser } from '@/lib/api';
import { advance } from '@/lib/server/queue';
import { approvalView } from '@/lib/server/views';

const UNDOABLE: readonly ActionKind[] = ['send_email', 'chat_post'];
const MS_PER_SECOND = 1000;

const decideSchema = z.object({
  decision: z.enum(['approve', 'decline']),
  /** The hash of the values the owner saw. A stale screen can't approve changed values. */
  actionHash: z.string().length(64),
  reason: z.string().max(500).optional(),
});

export const POST = withUser<{ approvalId: string }>(async ({ userId, request, params }) => {
  const body = await readBody(request, decideSchema);
  if (!body.ok) return body.response;
  const surface = request.headers.get('x-hikiuke-surface') ?? 'web';
  const decided = await decideApproval(
    userId,
    params.approvalId,
    body.data.decision === 'approve' ? 'approved' : 'declined',
    body.data.actionHash,
    surface,
    body.data.reason,
  );
  if (!decided) {
    const current = await getApproval(userId, params.approvalId).catch(() => null);
    if (!current)
      return apiError(
        404,
        'not_found',
        "This decision doesn't exist, or it belongs to another account.",
      );
    if (current.status !== 'pending') {
      return apiError(
        409,
        'already_decided',
        `Already handled: ${current.status.replace('_', ' ')}.`,
      );
    }
    return apiError(
      409,
      'values_changed',
      'The details changed since you opened this. Look again before deciding.',
    );
  }
  const approved = decided.status === 'approved';
  await appendEvents({ id: decided.runId, userId }, [
    {
      kind: 'approval',
      payload: {
        approvalId: decided.id,
        status: decided.status,
        text: approved ? `You approved it on ${surface}` : `You declined it on ${surface}`,
      },
    },
  ]);
  // A send waits out its undo window before the run picks it up.
  const delay =
    approved && UNDOABLE.includes(decided.actionKind) ? SEND_UNDO_WINDOW_MS / MS_PER_SECOND : 0;
  await advance(decided.runId, delay);
  // Replace the alert on every other device with what happened (same tag, no sound).
  await enqueueNotify(await getSender(), {
    userId,
    kind: 'handled',
    tag: `approval-${decided.id}`,
    title: approved ? 'Approved' : 'Declined',
    body: `${approved ? 'You approved it' : 'You declined it'} on ${surface}.`,
    url: `/runs/${decided.runId}`,
  });
  return NextResponse.json({ approval: approvalView(decided) });
});
