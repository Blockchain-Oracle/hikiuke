/**
 * The Hikiuke worker: runs agents, expires approvals, reconciles uncertain writes, sweeps lost runs.
 * Same image as the web app's dependencies; started with `node dist/main.mjs`.
 */

import type { NotifyJob } from '@hikiuke/core/queues';
import { QUEUES } from '@hikiuke/core/queues';
import { createBoss, ensureQueues, RUN_RETRY_LIMIT } from '@hikiuke/db/queue';
import { advanceRun } from './jobs/advance-run.ts';
import { expireApproval } from './jobs/expire-approval.ts';
import { reconcileAction } from './jobs/reconcile-action.ts';
import { routineTick } from './jobs/routine-tick.ts';
import { sweepRuns } from './jobs/sweep-runs.ts';
import { KillSwitch } from './kill-switch.ts';
import { configureNotify, sendAlert } from './notify.ts';

const RUN_CONCURRENCY = 4;
const SWEEP_CRON = '* * * * *';

const boss = createBoss('worker');
const kills = new KillSwitch();

boss.on('error', (error) => console.error('[boss]', error));

await boss.start();
await ensureQueues(boss);
await kills.listen();
configureNotify(boss);

await boss.work<{ runId: string }>(
  QUEUES.advanceRun,
  { localConcurrency: RUN_CONCURRENCY },
  async ([job]) => {
    if (!job) return;
    const isLastAttempt = job.retryCount >= RUN_RETRY_LIMIT;
    await advanceRun(job.data.runId, job.signal, isLastAttempt, { boss, kills });
  },
);
await boss.work<{ approvalId: string }>(QUEUES.expireApproval, async ([job]) => {
  if (job) await expireApproval(job.data.approvalId, boss);
});
await boss.work<{ approvalId: string }>(QUEUES.reconcileAction, async ([job]) => {
  if (job) await reconcileAction(job.data.approvalId, boss);
});
await boss.work(QUEUES.sweepRuns, async () => sweepRuns(boss));
await boss.work<NotifyJob>(QUEUES.notify, async ([job]) => {
  if (job) await sendAlert(job.data);
});
await boss.work<{ routineId: string }>(QUEUES.routineTick, async ([job]) => {
  if (job) await routineTick(job.data.routineId, boss);
});
await boss.schedule(QUEUES.sweepRuns, SWEEP_CRON);

console.info('[worker] ready');

async function shutdown(signal: string) {
  console.info(`[worker] ${signal}: stopping`);
  // Abort in-flight runs so their jobs retry from the last checkpoint on the next worker.
  kills.abortAll();
  await boss.stop({ graceful: true });
  await kills.close();
  process.exit(0);
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
