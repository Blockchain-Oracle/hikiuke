/** Reading the owner's calendar, finding free time, and the two calendar writes. */

import { instantToLocal, localToInstant } from '@hikiuke/core/zoned-time';
import { freeWindows, listEvents } from '@hikiuke/integrations/calendar';
import { type ToolSet, tool } from 'ai';
import { z } from 'zod';
import {
  calendarCreate,
  calendarMove,
  createEventInput,
  moveEventInput,
} from '../actions/calendar-event.ts';
import { executeAction } from '../actions/execute.ts';
import type { RunContext } from '../context.ts';
import { noteCall, noteResult, seeUntrusted } from './steps.ts';

const MS_PER_MINUTE = 60_000;
const MAX_FREE_SLOTS = 12;
const DAY_START_DEFAULT = '09:00';
const DAY_END_DEFAULT = '18:00';

const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const clock = z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM');

/** Free time inside working hours, at least `minutes` long, in the owner's local time. */
function slotsWithinDay(
  windows: { start: Date; end: Date }[],
  day: string,
  dayStart: string,
  dayEnd: string,
  minutes: number,
  timeZone: string,
) {
  const open = localToInstant(`${day}T${dayStart}`, timeZone).getTime();
  const close = localToInstant(`${day}T${dayEnd}`, timeZone).getTime();
  return windows
    .map((w) => ({
      start: Math.max(w.start.getTime(), open, Date.now()),
      end: Math.min(w.end.getTime(), close),
    }))
    .filter((w) => w.end - w.start >= minutes * MS_PER_MINUTE)
    .map(
      (w) =>
        `${instantToLocal(new Date(w.start), timeZone)} to ${instantToLocal(new Date(w.end), timeZone).slice(11)}`,
    );
}

function daysBetween(from: string, to: string): string[] {
  const days: string[] = [];
  const cursor = new Date(`${from}T00:00:00Z`);
  const last = new Date(`${to}T00:00:00Z`);
  while (cursor <= last) {
    days.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

export function calendarTools(ctx: RunContext): ToolSet {
  const calendar = ctx.calendar;
  if (!calendar) return {};
  const timeZone = ctx.owner.timezone;

  return {
    calendar_list_events: tool({
      description: `List events on the owner's calendar between two dates (inclusive), in their time zone (${timeZone}).`,
      inputSchema: z.object({ from: localDate, to: localDate, query: z.string().optional() }),
      execute: async ({ from, to, query }) => {
        await noteCall(ctx, 'calendar_list_events', `Checking your calendar ${from} to ${to}`, {
          from,
          to,
        });
        const events = await listEvents(calendar.target, {
          from: localToInstant(`${from}T00:00`, timeZone),
          to: localToInstant(`${to}T23:59`, timeZone),
          query,
          timeZone,
        });
        await noteResult(
          ctx,
          'calendar_list_events',
          `Found ${events.length} event${events.length === 1 ? '' : 's'}`,
        );
        if (events.length === 0) return 'No events in that range.';
        const lines = events.map(
          (e) =>
            `- eventId=${e.id} | ${e.start} to ${e.end} | "${e.title}" | guests: ${e.attendees.join(', ') || 'none'}`,
        );
        return seeUntrusted(ctx, 'calendar events', lines.join('\n'));
      },
    }),

    calendar_find_free_time: tool({
      description: `Find free time on the owner's calendar, within working hours, at least a given length. Dates in ${timeZone}.`,
      inputSchema: z.object({
        from: localDate,
        to: localDate,
        minutes: z.number().int().min(5).max(480),
        dayStart: clock.default(DAY_START_DEFAULT),
        dayEnd: clock.default(DAY_END_DEFAULT),
      }),
      execute: async ({ from, to, minutes, dayStart, dayEnd }) => {
        await noteCall(
          ctx,
          'calendar_find_free_time',
          `Finding ${minutes}-minute gaps ${from} to ${to}`,
          { from, to, minutes },
        );
        const windows = await freeWindows(
          calendar.target,
          localToInstant(`${from}T00:00`, timeZone),
          localToInstant(`${to}T23:59`, timeZone),
          timeZone,
        );
        const slots = daysBetween(from, to)
          .flatMap((day) => slotsWithinDay(windows, day, dayStart, dayEnd, minutes, timeZone))
          .slice(0, MAX_FREE_SLOTS);
        await noteResult(
          ctx,
          'calendar_find_free_time',
          `Found ${slots.length} free window${slots.length === 1 ? '' : 's'}`,
        );
        return slots.length
          ? `Free (${timeZone}):\n${slots.map((s) => `- ${s}`).join('\n')}`
          : 'No free time in that range.';
      },
    }),

    [calendarCreate.toolName]: tool({
      description:
        "Add an event to the owner's calendar. Goes to the owner for approval unless allowed; say explicitly whether guests get an email.",
      inputSchema: createEventInput,
      execute: async (input, { toolCallId }) =>
        executeAction(calendarCreate, input, toolCallId, ctx),
    }),

    [calendarMove.toolName]: tool({
      description:
        'Move an existing event to a new time. Goes to the owner for approval unless allowed; say explicitly whether guests get an email.',
      inputSchema: moveEventInput,
      execute: async (input, { toolCallId }) => executeAction(calendarMove, input, toolCallId, ctx),
    }),
  };
}
