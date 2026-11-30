/**
 * Run lifecycle (context/product-fidelity/flows.md §1). Every surface shows these same states with
 * these same words.
 */

export const RUN_STATUSES = [
  'queued',
  'running',
  'waiting_on_you',
  'stopping',
  'stopped',
  'succeeded',
  'partly_done',
  'failed',
  'unknown',
] as const;

export type RunStatus = (typeof RUN_STATUSES)[number];

export const RUN_STATUS_LABEL: Record<RunStatus, string> = {
  queued: 'Starting',
  running: 'Working',
  waiting_on_you: 'Needs you',
  stopping: 'Stopping',
  stopped: 'Stopped',
  succeeded: 'Done',
  partly_done: 'Partly done',
  failed: "Couldn't finish",
  unknown: 'Checking',
};

/** States in which the run can still act, so Stop applies. */
export const ACTIVE_RUN_STATUSES: readonly RunStatus[] = [
  'queued',
  'running',
  'waiting_on_you',
  'unknown',
];

/** `agent`: a job the agent opened itself from another job's findings (start_thread). */
export const RUN_SOURCES = [
  'routine',
  'hand_over',
  'voice',
  'trap_pack',
  'suggestion',
  'agent',
] as const;

/** How a job the agent opened names where it came from: the first line of its request. */
export function openedFromLine(parentTitle: string, parentRunId: string): string {
  return `Opened from the job "${parentTitle}" (run ${parentRunId}).`;
}

/** The parent job's title from a request openedFromLine started, or null. */
export function openedFromTitle(request: string): string | null {
  return /^Opened from the job "(.*)" \(run [0-9a-f-]+\)\./.exec(request)?.[1] ?? null;
}
export type RunSource = (typeof RUN_SOURCES)[number];

/** What a step in the audit trail records (stack-runtime.md: saw, decided, called, got back...). */
export const RUN_EVENT_KINDS = [
  'saw',
  'decided',
  'called',
  'got',
  'policy',
  'approval',
  'question',
  'flag',
  'cost',
  'status',
  'session',
] as const;

export type RunEventKind = (typeof RUN_EVENT_KINDS)[number];

export function isActiveRun(status: RunStatus): boolean {
  return ACTIVE_RUN_STATUSES.includes(status);
}
