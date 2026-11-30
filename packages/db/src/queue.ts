/**
 * pg-boss on the same Postgres, in schema `pgboss`. The web app only sends; the worker also works.
 * Both call `ensureQueues` so either can start first.
 */

import { type NotifyJob, QUEUES } from '@hikiuke/core/queues';
import { PgBoss } from 'pg-boss';
import { assertDatabaseConfigured } from './client.ts';

const BOSS_SCHEMA = 'pgboss';
const RUN_HEARTBEAT_SECONDS = 30;
const RUN_EXPIRE_SECONDS = 15 * 60;
export const RUN_RETRY_LIMIT = 3;
const RUN_RETRY_DELAY_SECONDS = 5;
const RECONCILE_RETRY_LIMIT = 5;
const VOICE_RECORDING_RETRIES = 8;
const VOICE_RECORDING_RETRY_SECONDS = 15;
const RECONCILE_RETRY_DELAY_SECONDS = 30;
/** Retries every 15 s for up to an hour: covers the longest call we'd expect. */
const AFTER_CALL_RETRIES = 240;

export function createBoss(role: 'sender' | 'worker'): PgBoss {
  assertDatabaseConfigured();
  return new PgBoss({
    connectionString: process.env.DATABASE_URL,
    schema: BOSS_SCHEMA,
    // Only the worker runs maintenance and cron; a sender just inserts jobs.
    supervise: role === 'worker',
    schedule: role === 'worker',
  });
}

export async function ensureQueues(boss: PgBoss): Promise<void> {
  await boss.createQueue(QUEUES.advanceRun, {
    // One active advance per run (singletonKey = runId); more may wait behind it.
    policy: 'singleton',
    heartbeatSeconds: RUN_HEARTBEAT_SECONDS,
    expireInSeconds: RUN_EXPIRE_SECONDS,
    retryLimit: RUN_RETRY_LIMIT,
    retryDelay: RUN_RETRY_DELAY_SECONDS,
  });
  await boss.createQueue(QUEUES.expireApproval, { retryLimit: RUN_RETRY_LIMIT });
  await boss.createQueue(QUEUES.reconcileAction, {
    retryLimit: RECONCILE_RETRY_LIMIT,
    retryDelay: RECONCILE_RETRY_DELAY_SECONDS,
    retryBackoff: true,
  });
  await boss.createQueue(QUEUES.sweepRuns);
  await boss.createQueue(QUEUES.routineTick);
  await boss.createQueue(QUEUES.expireTrials);
  // ElevenLabs processes a call for a little while after it ends: retry patiently.
  await boss.createQueue(QUEUES.voiceRecording, {
    retryLimit: VOICE_RECORDING_RETRIES,
    retryDelay: VOICE_RECORDING_RETRY_SECONDS,
  });
  await boss.createQueue(QUEUES.mailNotice, { retryLimit: RUN_RETRY_LIMIT });
  await boss.createQueue(QUEUES.cardDue, { retryLimit: RUN_RETRY_LIMIT });
  await boss.createQueue(QUEUES.placeCall, { retryLimit: 0 });
  // A call can last a while: keep looking until it's over and processed.
  await boss.createQueue(QUEUES.afterCall, {
    retryLimit: AFTER_CALL_RETRIES,
    retryDelay: VOICE_RECORDING_RETRY_SECONDS,
  });
  await boss.createQueue(QUEUES.notify, {
    retryLimit: RECONCILE_RETRY_LIMIT,
    retryDelay: RUN_RETRY_DELAY_SECONDS,
  });
}

let sender: Promise<PgBoss> | null = null;

/** The web app's shared sender, started on first use. */
export function getSender(): Promise<PgBoss> {
  sender ??= (async () => {
    const boss = createBoss('sender');
    boss.on('error', (error) => console.error('[queue]', error));
    await boss.start();
    await ensureQueues(boss);
    return boss;
  })();
  return sender;
}

export interface AdvanceOptions {
  /** Seconds to wait first, e.g. the undo window after approving a send. */
  readonly startAfterSeconds?: number;
}

export async function enqueueAdvance(boss: PgBoss, runId: string, options: AdvanceOptions = {}) {
  return boss.send(
    QUEUES.advanceRun,
    { runId },
    { singletonKey: runId, startAfter: options.startAfterSeconds ?? 0 },
  );
}

export async function enqueueNotify(boss: PgBoss, job: NotifyJob) {
  return boss.send(QUEUES.notify, job);
}

/** One schedule per routine (key = routine id), run in the owner's time zone. */
export async function scheduleRoutine(
  boss: PgBoss,
  routineId: string,
  cron: string,
  timezone: string,
) {
  await boss.schedule(QUEUES.routineTick, cron, { routineId }, { tz: timezone, key: routineId });
}

export async function unscheduleRoutine(boss: PgBoss, routineId: string) {
  await boss.unschedule(QUEUES.routineTick, routineId);
}
