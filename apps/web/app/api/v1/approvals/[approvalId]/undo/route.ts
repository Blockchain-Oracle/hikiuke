import { SEND_UNDO_WINDOW_MS } from '@hikiuke/core/constants';
import { undoApproval } from '@hikiuke/db/queries/approvals';
import { appendEvents } from '@hikiuke/db/queries/events';
import { NextResponse } from 'next/server';
import { apiError, withUser } from '@/lib/api';
import { approvalView } from '@/lib/server/views';

export const POST = withUser<{ approvalId: string }>(async ({ userId, params }) => {
  const reverted = await undoApproval(
    userId,
    params.approvalId,
    new Date(Date.now() - SEND_UNDO_WINDOW_MS),
  );
  if (!reverted) return apiError(409, 'too_late', 'Too late to undo: it has already gone ahead.');
  await appendEvents({ id: reverted.runId, userId }, [
    {
      kind: 'approval',
      payload: { approvalId: reverted.id, status: 'pending', text: 'You undid the approval' },
    },
  ]);
  return NextResponse.json({ approval: approvalView(reverted) });
});
