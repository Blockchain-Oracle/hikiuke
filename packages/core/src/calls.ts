/**
 * Scheduled phone calls (Abu, 30 Nov): "call me at 3pm tomorrow about the trip". Hikiuke dials the
 * owner's own number at that time and talks with them; nobody else is ever called.
 */

export const SCHEDULED_CALL_STATUSES = [
  /** Proposed by the agent; waits for the owner to confirm the time on its card. */
  'proposed',
  'scheduled',
  'calling',
  'done',
  /** Rang, nobody picked up (no answer, busy, voicemail). */
  'missed',
  'cancelled',
  'failed',
] as const;
export type ScheduledCallStatus = (typeof SCHEDULED_CALL_STATUSES)[number];

/** Calls that may still ring: the card offers Change and Cancel. */
export const OPEN_CALL_STATUSES: readonly ScheduledCallStatus[] = ['proposed', 'scheduled'];

/** A phone line costs money and a wrong number bothers someone: a small daily ceiling. */
export const CALLS_PER_DAY = 3;
/** Far enough ahead that confirming doesn't race the call, near enough to stay relevant. */
export const CALL_MIN_LEAD_MS = 60_000;
export const CALL_MAX_AHEAD_MS = 30 * 24 * 60 * 60 * 1000;
export const CALL_TOPIC_MAX_CHARS = 200;

/** E.164: a plus, a country code and up to 15 digits in all. */
export const PHONE_NUMBER = /^\+[1-9]\d{7,14}$/;

/** Spaces, dashes and brackets people type are dropped; a leading 00 becomes +. */
export function normalisePhoneNumber(input: string): string {
  const compact = input.replace(/[\s().-]/g, '');
  return compact.startsWith('00') ? `+${compact.slice(2)}` : compact;
}

/** "+234 803 ••• 4567": enough to recognise your own number, not to read it out. */
export function maskPhoneNumber(number: string): string {
  if (number.length < 8) return number;
  return `${number.slice(0, 4)} ${number.slice(4, 7)} ••• ${number.slice(-4)}`;
}
