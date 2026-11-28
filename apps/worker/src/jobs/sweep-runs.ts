/** runs.sweep: re-enqueue runs left queued or stopping, e.g. if a send was lost between insert and queue. */

import { listStaleQueuedRuns } from '@hikiuke/db/queries/runs';
import { enqueueAdvance } from '@hikiuke/db/queue';
import type { PgBoss } from 'pg-boss';

const STALE_AFTER_MS = 60_000;

export async function sweepRuns(boss: PgBoss) {
  const stale = await listStaleQueuedRuns(new Date(Date.now() - STALE_AFTER_MS));
  for (const run of stale) await enqueueAdvance(boss, run.id);
  if (stale.length > 0) console.info(`[sweep] re-enqueued ${stale.length} run(s)`);
}
