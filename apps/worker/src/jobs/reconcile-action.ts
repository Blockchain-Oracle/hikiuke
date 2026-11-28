/**
 * action.reconcile: a write timed out, so we don't know if it landed. Look at the destination
 * (for an email, Gmail Sent with the reference) before anything could retry it.
 */

import { actionSpecFor } from '@hikiuke/agent/actions/registry';
import { actionRef } from '@hikiuke/agent/hash';
import { loadApprovalForWorker, transitionApproval } from '@hikiuke/db/queries/approvals';
import { appendEvents } from '@hikiuke/db/queries/events';
import { loadRunForWorker } from '@hikiuke/db/queries/runs';
import type { PgBoss } from 'pg-boss';
import { buildRunContext } from '../run-context.ts';

export async function reconcileAction(approvalId: string, boss: PgBoss) {
  const approval = await loadApprovalForWorker(approvalId);
  if (approval?.status !== 'uncertain') return;
  const spec = actionSpecFor(approval.toolName);
  const run = await loadRunForWorker(approval.runId);
  if (!spec || !run) return;
  const ctx = await buildRunContext(run, new AbortController().signal, boss);
  const landed = await spec.reconcile(approval.input, ctx, actionRef(approval.id));
  await transitionApproval(approval.id, ['uncertain'], landed, {
    outcome: { ...(approval.outcome ?? {}), reconciled: landed },
  });
  await appendEvents(run, [
    {
      kind: 'approval',
      payload: {
        approvalId,
        status: landed,
        text:
          landed === 'done'
            ? 'Checked: it did go through.'
            : "Checked: it didn't go through, and nothing was sent twice.",
      },
    },
  ]);
}
