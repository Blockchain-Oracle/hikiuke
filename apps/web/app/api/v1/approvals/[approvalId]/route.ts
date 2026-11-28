import { actionHash } from '@hikiuke/agent/hash';
import { editPendingApproval, getApproval } from '@hikiuke/db/queries/approvals';
import { appendEvents } from '@hikiuke/db/queries/events';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError, readBody, withUser } from '@/lib/api';
import { approvalView } from '@/lib/server/views';

const BODY_MAX_CHARS = 20_000;
const editSchema = z.object({ body: z.string().trim().min(1).max(BODY_MAX_CHARS) });

/** Edit the text of a pending reply. The approval keeps waiting, now bound to the new text. */
export const PATCH = withUser<{ approvalId: string }>(async ({ userId, request, params }) => {
  const body = await readBody(request, editSchema);
  if (!body.ok) return body.response;
  const current = await getApproval(userId, params.approvalId).catch(() => null);
  if (!current)
    return apiError(
      404,
      'not_found',
      "This decision doesn't exist, or it belongs to another account.",
    );
  if (current.status !== 'pending')
    return apiError(409, 'already_decided', 'Only a waiting decision can be edited.');
  if (current.preview.type !== 'email_reply')
    return apiError(400, 'not_editable', 'This kind of action can’t be edited here.');

  const input = { ...current.input, body: body.data.body };
  const edited = await editPendingApproval(userId, current.id, {
    input,
    preview: { ...current.preview, body: body.data.body },
    actionHash: actionHash(current.toolName, input),
  });
  if (!edited) return apiError(409, 'already_decided', 'It was decided while you were editing.');
  await appendEvents({ id: edited.runId, userId }, [
    {
      kind: 'approval',
      payload: { approvalId: edited.id, status: 'pending', text: 'You edited the text' },
    },
  ]);
  return NextResponse.json({ approval: approvalView(edited) });
});
