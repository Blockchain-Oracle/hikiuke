/**
 * The Hikiuke worker: runs agents, expires approvals, reconciles uncertain writes, sweeps lost runs.
 * Same image as the web app's dependencies; started with `node dist/main.mjs`.
 */

import type { NotifyJob } from '@hikiuke/core/queues';
import { QUEUES } from '@hikiuke/core/queues';
import { createBoss, ensureQueues, RUN_RETRY_LIMIT } from '@hikiuke/db/queue';
import { browserSessions } from './browser/sessions.ts';
import { advanceRun } from './jobs/advance-run.ts';
import { type CardDueJob, cardDue } from './jobs/card-due.ts';
import { expireApproval } from './jobs/expire-approval.ts';
import { expireTrials } from './jobs/expire-trials.ts';
import { type MailNoticeJob, noticeNewMail } from './jobs/mail-notice.ts';
import { reconcileAction } from './jobs/reconcile-action.ts';
import { routineTick } from './jobs/routine-tick.ts';
import {
  type AfterCallJob,
  afterScheduledCall,
  type PlaceCallJob,
  placeScheduledCall,
} from './jobs/scheduled-call.ts';
import { sweepRuns } from './jobs/sweep-runs.ts';
import { saveVoiceRecording, type VoiceRecordingJob } from './jobs/voice-recording.ts';
import { KillSwitch } from './kill-switch.ts';
import { startLiveServer } from './live-server.ts';
import { configureNotify, sendAlert } from './notify.ts';

const RUN_CONCURRENCY = 4;
/** Every hour, on the hour: trials past their day are deleted. */
const TRIAL_EXPIRY_CRON = '0 * * * *';
const SWEEP_CRON = '* * * * *';

const boss = createBoss('worker');
const kills = new KillSwitch();

boss.on('error', (error) => console.error('[boss]', error));

await boss.start();
await ensureQueues(boss);
await kills.listen();
configureNotify(boss);
startLiveServer();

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
await boss.work(QUEUES.expireTrials, async () => expireTrials());
await boss.work<VoiceRecordingJob>(QUEUES.voiceRecording, async ([job]) => {
  if (job) await saveVoiceRecording(job.data);
});
await boss.work<MailNoticeJob>(QUEUES.mailNotice, async ([job]) => {
  if (job) await noticeNewMail(job.data);
});
await boss.work<CardDueJob>(QUEUES.cardDue, async ([job]) => {
  if (job) await cardDue(job.data, boss);
});
await boss.work<PlaceCallJob>(QUEUES.placeCall, async ([job]) => {
  if (job) await placeScheduledCall(job.data, boss);
});
await boss.work<AfterCallJob>(QUEUES.afterCall, async ([job]) => {
  if (job) await afterScheduledCall(job.data, boss);
});
await boss.schedule(QUEUES.sweepRuns, SWEEP_CRON);
await boss.schedule(QUEUES.expireTrials, TRIAL_EXPIRY_CRON);

console.info('[worker] ready');

async function shutdown(signal: string) {
  console.info(`[worker] ${signal}: stopping`);
  // Abort in-flight runs so their jobs retry from the last checkpoint on the next worker.
  kills.abortAll();
  // Hosted browsers can't follow a run to another worker; release them so none are left billing.
  await browserSessions.releaseAll();
  await boss.stop({ graceful: true });
  await kills.close();
  process.exit(0);
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
