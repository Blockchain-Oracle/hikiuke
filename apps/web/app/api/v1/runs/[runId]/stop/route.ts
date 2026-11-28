import { getRun } from '@hikiuke/db/queries/runs';
import { requestStop } from '@hikiuke/db/queries/stop';
import { NextResponse } from 'next/server';
import { apiError, withUser } from '@/lib/api';
import { advance } from '@/lib/server/queue';

/** Stop one run: cancel what waits, abort what runs; the worker confirms "Stopped". */
export const POST = withUser<{ runId: string }>(async ({ userId, params }) => {
  const run = await getRun(userId, params.runId).catch(() => null);
  if (!run)
    return apiError(404, 'not_found', "This run doesn't exist, or it belongs to another account.");
  const receipt = await requestStop(userId, 'You stopped it', run.id);
  for (const id of receipt.runIds) await advance(id);
  return NextResponse.json({
    runsStopped: receipt.runIds.length,
    approvalsCancelled: receipt.approvalsCancelled,
  });
});
