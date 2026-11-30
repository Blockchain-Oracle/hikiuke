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

export const RUN_SOURCES = ['routine', 'hand_over', 'voice', 'trap_pack', 'suggestion'] as const;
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
