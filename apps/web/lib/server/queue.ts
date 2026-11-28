/** The web app only records and enqueues; the worker does the work (plan §2). */

import 'server-only';

import { enqueueAdvance, getSender } from '@hikiuke/db/queue';

export async function advance(runId: string, startAfterSeconds = 0) {
  await enqueueAdvance(await getSender(), runId, { startAfterSeconds });
}
