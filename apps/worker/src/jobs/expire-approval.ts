/** approval.expire: an unanswered approval lapses; the run carries on and says what didn't happen. */

import { loadApprovalForWorker, transitionApproval } from '@hikiuke/db/queries/approvals';
import { appendEvents } from '@hikiuke/db/queries/events';
import { enqueueAdvance } from '@hikiuke/db/queue';
import type { PgBoss } from 'pg-boss';

export async function expireApproval(approvalId: string, boss: PgBoss) {
  const approval = await loadApprovalForWorker(approvalId);
  if (approval?.status !== 'pending' || approval.expiresAt.getTime() > Date.now()) return;
  const moved = await transitionApproval(approval.id, ['pending'], 'expired', {
    decidedAt: new Date(),
    decidedOn: 'expiry',
  });
  if (!moved) return;
  await appendEvents({ id: approval.runId, userId: approval.userId }, [
    {
      kind: 'approval',
      payload: { approvalId, status: 'expired', text: 'The approval expired, so it was not done.' },
    },
  ]);
  await enqueueAdvance(boss, approval.runId);
}
