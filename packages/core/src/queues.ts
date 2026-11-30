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
  /** Sends an alert to every device the owner turned alerts on for. */
  notify: 'notify.send',
  /** A scheduled routine's moment came (pg-boss cron, in the owner's time zone). */
  routineTick: 'routine.tick',
  /** Deletes Try it now workspaces past their day, with everything they connected (hourly). */
  expireTrials: 'trials.expire',
  /** After a voice call: fetch its recording and transcript from ElevenLabs into the call's note. */
  voiceRecording: 'voice.recording',
  /** After triage: a second look at mail that isn't noise, for cards that would help (M7). */
  mailNotice: 'mail.notice',
  /** A card the owner accepted for later: a reminder to post and push, or a job to start. */
  cardDue: 'card.due',
  /** A scheduled phone call's moment came: dial the owner's own number. */
  placeCall: 'call.place',
  /** After a phone call: was it answered, and save its recording, transcript and jobs. */
  afterCall: 'call.after',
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

export type NotifyKind =
  | 'decision'
  | 'question'
  | 'flag'
  | 'failure'
  | 'handled'
  | 'test'
  | 'digest'
  | 'reminder';

export interface NotifyJob {
  readonly userId: string;
  readonly kind: NotifyKind;
  /** Alerts with the same tag replace each other, so "Handled" replaces the decision it answers. */
  readonly tag: string;
  readonly title: string;
  readonly body: string;
  /** Opened when the alert is tapped: the exact decision, not the home screen. */
  readonly url: string;
}
