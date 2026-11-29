/** Formatting shared by every screen, so times, money and costs read the same everywhere. */

const MICROS_PER_DOLLAR = 1_000_000;
const MS_PER_SECOND = 1000;
const MINUTE_S = 60;
const HOUR_S = 60 * MINUTE_S;
const DAY_S = 24 * HOUR_S;
const WEEK_S = 7 * DAY_S;
const JUST_NOW_S = 45;
const SMALLEST_SHOWN_DOLLARS = 0.01;

/** Model cost in US dollars: "$0.04", or "<$0.01" for tiny amounts. */
export function formatCost(micros: number): string {
  const dollars = micros / MICROS_PER_DOLLAR;
  if (dollars === 0) return '$0.00';
  if (dollars < SMALLEST_SHOWN_DOLLARS) return '<$0.01';
  return `$${dollars.toFixed(2)}`;
}

/** "just now", "4 min ago", "2 h ago", "3 days ago", then a date. */
export function timeAgo(iso: string | Date, now = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / MS_PER_SECOND));
  if (seconds < JUST_NOW_S) return 'just now';
  if (seconds < HOUR_S) return `${Math.round(seconds / MINUTE_S)} min ago`;
  if (seconds < DAY_S) return `${Math.round(seconds / HOUR_S)} h ago`;
  if (seconds < WEEK_S) return `${Math.round(seconds / DAY_S)} days ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/** "in 23 h", "in 12 min" for expiries. */
export function timeLeft(iso: string, now = Date.now()): string {
  const seconds = Math.round((new Date(iso).getTime() - now) / MS_PER_SECOND);
  if (seconds <= 0) return 'expired';
  if (seconds < HOUR_S) return `in ${Math.max(1, Math.round(seconds / MINUTE_S))} min`;
  if (seconds < DAY_S) return `in ${Math.round(seconds / HOUR_S)} h`;
  return `in ${Math.round(seconds / DAY_S)} days`;
}

/** One locale everywhere, so the server's first paint matches the browser (24-hour, like a messenger). */
const DISPLAY_LOCALE = 'en-GB';

/** "14:05", in the owner's time zone when given (server and browser then agree). */
export function clockTime(iso: string, timeZone?: string): string {
  return new Date(iso).toLocaleTimeString(DISPLAY_LOCALE, {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  });
}

/** "1m 04s" from start to end (or now). */
export function duration(fromIso: string, toIso: string | null, now = Date.now()): string {
  const ms = (toIso ? new Date(toIso).getTime() : now) - new Date(fromIso).getTime();
  const total = Math.max(0, Math.round(ms / MS_PER_SECOND));
  const minutes = Math.floor(total / MINUTE_S);
  const seconds = total % MINUTE_S;
  return minutes > 0 ? `${minutes}m ${String(seconds).padStart(2, '0')}s` : `${seconds}s`;
}

const DAYS_SHOWN_AS_WEEKDAY = 6;
const DAY_MS = DAY_S * MS_PER_SECOND;

/** Midnight (as a UTC timestamp) of the calendar day `date` falls on in `timeZone`. */
function dayKey(date: Date, timeZone?: string): number {
  const ymd = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
  return Date.parse(`${ymd}T00:00:00Z`);
}

function daysAgo(iso: string | Date, timeZone?: string, now = new Date()): number {
  return Math.round((dayKey(now, timeZone) - dayKey(new Date(iso), timeZone)) / DAY_MS);
}

/** A thread row's time, like a messenger: "08:12", "Yesterday", "Fri", "12 Nov". */
export function listTime(iso: string | Date, timeZone?: string, now = new Date()): string {
  const days = daysAgo(iso, timeZone, now);
  const date = new Date(iso);
  if (days <= 0) return clockTime(date.toISOString(), timeZone);
  if (days === 1) return 'Yesterday';
  if (days <= DAYS_SHOWN_AS_WEEKDAY) {
    return date.toLocaleDateString(DISPLAY_LOCALE, { weekday: 'short', timeZone });
  }
  return date.toLocaleDateString(DISPLAY_LOCALE, { day: 'numeric', month: 'short', timeZone });
}

/** The chip between days in a thread: "Today", "Yesterday", "Friday 27 November". */
export function dayLabel(iso: string | Date, timeZone?: string, now = new Date()): string {
  const days = daysAgo(iso, timeZone, now);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return new Date(iso).toLocaleDateString(DISPLAY_LOCALE, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone,
  });
}

export function sameDay(a: string | Date, b: string | Date, timeZone?: string): boolean {
  return dayKey(new Date(a), timeZone) === dayKey(new Date(b), timeZone);
}
