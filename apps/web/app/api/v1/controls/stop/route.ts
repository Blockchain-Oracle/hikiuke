import { stopEverything } from '@hikiuke/db/queries/controls';
import { NextResponse } from 'next/server';
import { withUser } from '@/lib/api';
import { advance } from '@/lib/server/queue';

/** Stop everything: the flag, paused routines, and every active run aborted (flows.md §4). */
export const POST = withUser(async ({ userId }) => {
  const result = await stopEverything(userId, 'Stopped by you');
  // The worker turns each `stopping` run into `stopped` and confirms nothing is pending.
  for (const runId of result.runIds) await advance(runId);
  return NextResponse.json({
    stoppedAt: result.stoppedAt,
    routinesPaused: result.routinesPaused,
    runsStopped: result.runsStopped,
    approvalsCancelled: result.approvalsCancelled,
  });
});
