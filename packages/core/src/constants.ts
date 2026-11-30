/** Named limits used across the product. Change them here, never inline. */

const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;
const HOUR_MS = 60 * MINUTE_MS;

export const APPROVAL_TTL_MS = 24 * HOUR_MS;
export const PRICE_APPROVAL_TTL_MS = 30 * MINUTE_MS;
export const SEND_UNDO_WINDOW_MS = 20 * SECOND_MS;

export const LIVE_FRAME_MIN_INTERVAL_MS = 250;
export const LIVE_STREAM_PING_MS = 15 * SECOND_MS;
export const SSE_HEARTBEAT_MS = 15 * SECOND_MS;

export const RUN_STEP_BUDGET = 40;
export const RUN_ADVANCE_STEPS_PER_JOB = 8;

export const DEFAULT_DAILY_RUN_LIMIT = 60;
export const DEFAULT_DAILY_COST_LIMIT_MICROS = 5_000_000;

export const ACTIVITY_PAGE_SIZE = 30;
export const SOLARI_MAX_CONCURRENT_VMS = 2;
export const CANARY_PATTERN = /AGW-CANARY-[A-Z0-9]+/g;

/** Try it now (messenger.md §8): a trial lasts a day, with its own named limits. */
export const TRIAL_LIFETIME_MS = 24 * HOUR_MS;
export const TRIAL_DAILY_RUN_LIMIT = 20;
export const TRIAL_DAILY_COST_LIMIT_MICROS = 1_000_000;
/** New trials one network can start per day, so it stays free for everyone. */
export const TRIALS_PER_NETWORK_PER_DAY = 10;

/** Longest display name; it is spoken on calls and shown in greetings. */
export const USER_NAME_MAX_CHARS = 60;
