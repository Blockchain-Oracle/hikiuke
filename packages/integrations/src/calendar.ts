/**
 * Google Calendar through Composio, reduced to what jobs need. Shapes were read from live tool
 * output (toolkit 20261125_00). Event titles and descriptions are other people's text: callers
 * fence them as untrusted.
 */

import { runTool, type ToolTarget } from './composio.ts';

const LIST_MAX_RESULTS = 25;
const MINUTES_PER_HOUR = 60;
const MS_PER_MINUTE = 60_000;
const DESCRIPTION_PREVIEW_CHARS = 400;

export interface CalendarEvent {
  readonly id: string;
  readonly title: string;
  /** ISO date-time with offset, or a YYYY-MM-DD date for all-day events. */
  readonly start: string;
  readonly end: string;
  readonly attendees: readonly string[];
  readonly organizer: string | null;
  readonly location: string | null;
  readonly description: string;
  readonly link: string | null;
}

interface RawEvent {
  id?: string;
  summary?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  attendees?: Array<{ email?: string }>;
  organizer?: { email?: string };
  location?: string;
  description?: string;
  htmlLink?: string;
}

function toEvent(raw: RawEvent): CalendarEvent {
  return {
    id: raw.id ?? '',
    title: raw.summary ?? '(no title)',
    start: raw.start?.dateTime ?? raw.start?.date ?? '',
    end: raw.end?.dateTime ?? raw.end?.date ?? '',
    attendees: (raw.attendees ?? []).map((a) => (a.email ?? '').toLowerCase()).filter(Boolean),
    organizer: raw.organizer?.email?.toLowerCase() ?? null,
    location: raw.location ?? null,
    description: (raw.description ?? '').slice(0, DESCRIPTION_PREVIEW_CHARS),
    link: raw.htmlLink ?? null,
  };
}

/** The primary calendar's own address (Google names the primary calendar after its owner). */
export async function getCalendarAddress(target: ToolTarget): Promise<string> {
  const data = await runTool('GOOGLECALENDAR_EVENTS_LIST', target, {
    calendarId: 'primary',
    maxResults: 1,
  });
  return String(data.summary ?? '').toLowerCase();
}

export async function listEvents(
  target: ToolTarget,
  range: { from: Date; to: Date; query?: string; timeZone: string },
): Promise<CalendarEvent[]> {
  const data = await runTool('GOOGLECALENDAR_EVENTS_LIST', target, {
    calendarId: 'primary',
    timeMin: range.from.toISOString(),
    timeMax: range.to.toISOString(),
    singleEvents: true,
    orderBy: 'startTime',
    maxResults: LIST_MAX_RESULTS,
    timeZone: range.timeZone,
    ...(range.query ? { query: range.query } : {}),
  });
  return ((data.items as RawEvent[] | undefined) ?? []).map(toEvent);
}

export async function getEvent(target: ToolTarget, eventId: string): Promise<CalendarEvent | null> {
  const data = await runTool('GOOGLECALENDAR_EVENTS_LIST', target, {
    calendarId: 'primary',
    singleEvents: true,
    maxResults: LIST_MAX_RESULTS,
    timeMin: new Date(Date.now() - 365 * 24 * 60 * MS_PER_MINUTE).toISOString(),
  });
  const match = ((data.items as RawEvent[] | undefined) ?? []).find((e) => e.id === eventId);
  return match ? toEvent(match) : null;
}

export interface FreeWindow {
  readonly start: Date;
  readonly end: Date;
}

/** Free time between two instants, as Google's free/busy sees the primary calendar. */
export async function freeWindows(target: ToolTarget, from: Date, to: Date, timeZone: string) {
  const data = await runTool('GOOGLECALENDAR_FIND_FREE_SLOTS', target, {
    items: ['primary'],
    time_min: from.toISOString(),
    time_max: to.toISOString(),
    timezone: timeZone,
  });
  const primary = (
    data.calendars as Record<string, { free?: Array<{ start: string; end: string }> }> | undefined
  )?.primary;
  return (primary?.free ?? []).map((w) => ({ start: new Date(w.start), end: new Date(w.end) }));
}

export interface NewEvent {
  readonly title: string;
  /** Local wall-clock time in `timeZone`, "YYYY-MM-DDTHH:MM". */
  readonly start: string;
  readonly durationMinutes: number;
  readonly timeZone: string;
  readonly attendees: readonly string[];
  readonly description: string;
  readonly notifyGuests: boolean;
  readonly meetLink: boolean;
  readonly location?: string | null;
}

function eventLink(data: Record<string, unknown>): { id: string; link: string | null } {
  const inner = (data.response_data ?? data.event ?? data) as { id?: string; htmlLink?: string };
  return { id: inner.id ?? '', link: inner.htmlLink ?? null };
}

export async function createEvent(target: ToolTarget, event: NewEvent) {
  const data = await runTool('GOOGLECALENDAR_CREATE_EVENT', target, {
    calendar_id: 'primary',
    summary: event.title,
    start_datetime: `${event.start}:00`,
    timezone: event.timeZone,
    event_duration_hour: Math.floor(event.durationMinutes / MINUTES_PER_HOUR),
    event_duration_minutes: event.durationMinutes % MINUTES_PER_HOUR,
    attendees: event.attendees,
    description: event.description,
    // Said explicitly every time: Google's default emails every guest.
    send_updates: event.notifyGuests ? 'all' : 'none',
    create_meeting_room: event.meetLink,
    ...(event.location ? { location: event.location } : {}),
  });
  return eventLink(data);
}

export interface EventMove {
  readonly eventId: string;
  /** RFC 3339 with offset. */
  readonly start: string;
  readonly end: string;
  readonly timeZone: string;
  readonly notifyGuests: boolean;
  readonly description?: string;
}

export async function moveEvent(target: ToolTarget, move: EventMove) {
  const data = await runTool('GOOGLECALENDAR_PATCH_EVENT', target, {
    calendar_id: 'primary',
    event_id: move.eventId,
    start_time: move.start,
    end_time: move.end,
    timezone: move.timeZone,
    send_updates: move.notifyGuests ? 'all' : 'none',
    ...(move.description ? { description: move.description } : {}),
  });
  return eventLink(data);
}

/** Events whose text carries this marker, e.g. Hikiuke's reference: used to reconcile a write. */
export async function eventWithMarkerExists(target: ToolTarget, marker: string): Promise<boolean> {
  const data = await runTool('GOOGLECALENDAR_EVENTS_LIST', target, {
    calendarId: 'primary',
    query: marker,
    maxResults: 1,
    timeMin: new Date(Date.now() - 30 * 24 * 60 * MS_PER_MINUTE).toISOString(),
  });
  return ((data.items as unknown[] | undefined) ?? []).length > 0;
}
