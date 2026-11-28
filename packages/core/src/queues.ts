/**
 * Background queues (pg-boss) and Postgres NOTIFY channels shared by the web app and the worker.
 * The web app only records and enqueues; every slow thing runs in the worker.
 */

export const QUEUES = {
  /** Moves one run forward: a bounded number of model steps, or until it needs the owner. */
  advanceRun: 'run.advance',
  /** Marks an unanswered approval expired and lets its run carry on without it. */
  expireApproval: 'approval.expire',
  /** Checks the destination after a write whose outcome is unknown (Gmail Sent, the thread). */
  reconcileAction: 'action.reconcile',
  /** Re-enqueues runs left queued by a crash between the insert and the send. */
  sweepRuns: 'runs.sweep',
} as const;

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];

export const NOTIFY_CHANNELS = {
  /** `{ userId, runId, seq }` after every committed run event. Rows are read from the table. */
  runEvents: 'hikiuke_run_events',
  /** `{ userId, runId? }`: abort in-flight work now (Stop or Stop everything). */
  kill: 'hikiuke_kill',
} as const;

export interface RunEventNotice {
  readonly userId: string;
  readonly runId: string;
  readonly seq: number;
}

export interface KillNotice {
  readonly userId: string;
  /** Absent for Stop everything. */
  readonly runId?: string;
}
