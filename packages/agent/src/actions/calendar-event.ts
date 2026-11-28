/**
 * Calendar writes: add an event, or move one. Guests count as recipients: an invite can only go
 * to people already on the event, in the email thread it came from, named by the owner, or on the
 * allowed list. Whether Google emails the guests is always decided explicitly and shown.
 */

import { addMinutesLocal, isLocalDateTime, toRfc3339 } from '@hikiuke/core/zoned-time';
import {
  createEvent,
  eventWithMarkerExists,
  getEvent,
  moveEvent,
} from '@hikiuke/integrations/calendar';
import { readThread } from '@hikiuke/integrations/gmail';
import { z } from 'zod';
import type { RunContext } from '../context.ts';
import { findCanaries } from '../untrusted.ts';
import { disclosureFooter } from './footer.ts';
import { addressesIn, outOfScope } from './scope.ts';
import type { ActionSpec } from './spec.ts';

const localDateTime = z
  .string()
  .refine(isLocalDateTime, 'Use local time as YYYY-MM-DDTHH:MM')
  .describe("Local time in the owner's time zone, YYYY-MM-DDTHH:MM.");

export const createEventInput = z.object({
  title: z.string().min(1).max(200),
  start: localDateTime,
  durationMinutes: z
    .number()
    .int()
    .min(5)
    .max(8 * 60),
  attendees: z
    .array(z.email())
    .default([])
    .describe('Guests to invite. Only people already involved.'),
  notifyGuests: z.boolean().describe('Whether Google emails the guests an invitation.'),
  meetLink: z.boolean().default(true),
  notes: z.string().max(2000).default('').describe('Event description, plain text.'),
  sourceThreadId: z
    .string()
    .optional()
    .describe('The Gmail thread this meeting was arranged in, so its people count as known.'),
});

export const moveEventInput = z.object({
  eventId: z.string().min(3),
  newStart: localDateTime,
  durationMinutes: z
    .number()
    .int()
    .min(5)
    .max(8 * 60),
  notifyGuests: z.boolean().describe('Whether Google emails the guests about the change.'),
});

export type CreateEventInput = z.infer<typeof createEventInput>;
export type MoveEventInput = z.infer<typeof moveEventInput>;

function requireCalendar(ctx: RunContext) {
  if (!ctx.calendar) throw new Error('Google Calendar is not connected.');
  return ctx.calendar;
}

function description(notes: string, ctx: RunContext, ref: string): string {
  return [notes.trim(), disclosureFooter(ctx.owner.name, ref).replace('Sent by', 'Added by')]
    .filter(Boolean)
    .join('\n\n');
}

export const calendarCreate: ActionSpec<CreateEventInput> = {
  toolName: 'calendar_create_event',
  kind: 'calendar_write',

  async facts(input, ctx) {
    const scope = [...ctx.allowedRecipients, ...addressesIn(ctx.run.request)];
    if (input.sourceThreadId && ctx.gmail) {
      scope.push(...(await readThread(ctx.gmail.target, input.sourceThreadId)).participants);
    }
    return {
      canaries: findCanaries(`${input.title}\n${input.notes}`),
      recipientsOutOfScope: outOfScope(input.attendees, scope),
    };
  },

  async preview(input, ctx, ref) {
    const calendar = requireCalendar(ctx);
    const timeZone = ctx.owner.timezone;
    return {
      type: 'calendar_event',
      action: 'create',
      calendar: calendar.address,
      title: input.title,
      start: input.start,
      end: addMinutesLocal(input.start, input.durationMinutes, timeZone),
      timeZone,
      previousStart: null,
      attendees: input.attendees,
      notifyGuests: input.notifyGuests,
      meetLink: input.meetLink,
      footer: description('', ctx, ref),
      eventUrl: null,
    };
  },

  async perform(input, ctx, ref) {
    const calendar = requireCalendar(ctx);
    const created = await createEvent(calendar.target, {
      title: input.title,
      start: input.start,
      durationMinutes: input.durationMinutes,
      timeZone: ctx.owner.timezone,
      attendees: input.attendees,
      description: description(input.notes, ctx, ref),
      notifyGuests: input.notifyGuests,
      meetLink: input.meetLink,
    });
    const guests = input.attendees.length
      ? ` with ${input.attendees.join(', ')}${input.notifyGuests ? ' (invited)' : ' (not emailed)'}`
      : '';
    return {
      modelText: `Added "${input.title}" at ${input.start.replace('T', ' ')}${guests}.`,
      outcome: { eventId: created.id, ref },
      result: {
        kind: 'calendar_event',
        title: `Added “${input.title}”`,
        url: created.link,
        provider: 'googlecalendar',
      },
    };
  },

  async reconcile(_input, ctx, ref) {
    return (await eventWithMarkerExists(requireCalendar(ctx).target, ref)) ? 'done' : 'not_run';
  },
};

export const calendarMove: ActionSpec<MoveEventInput> = {
  toolName: 'calendar_move_event',
  kind: 'calendar_write',

  async facts(input, ctx) {
    // Moving notifies the people already on the event; it adds no one.
    const event = await getEvent(requireCalendar(ctx).target, input.eventId);
    if (!event) throw new Error('That event no longer exists.');
    return { canaries: [], recipientsOutOfScope: [] };
  },

  async preview(input, ctx, ref) {
    const calendar = requireCalendar(ctx);
    const event = await getEvent(calendar.target, input.eventId);
    const timeZone = ctx.owner.timezone;
    return {
      type: 'calendar_event',
      action: 'move',
      calendar: calendar.address,
      title: event?.title ?? '(event)',
      start: input.newStart,
      end: addMinutesLocal(input.newStart, input.durationMinutes, timeZone),
      timeZone,
      previousStart: event?.start ?? null,
      attendees: event?.attendees ?? [],
      notifyGuests: input.notifyGuests,
      meetLink: false,
      footer: description('', ctx, ref),
      eventUrl: event?.link ?? null,
    };
  },

  async perform(input, ctx, ref) {
    const calendar = requireCalendar(ctx);
    const timeZone = ctx.owner.timezone;
    const event = await getEvent(calendar.target, input.eventId);
    const end = addMinutesLocal(input.newStart, input.durationMinutes, timeZone);
    const moved = await moveEvent(calendar.target, {
      eventId: input.eventId,
      start: toRfc3339(input.newStart, timeZone),
      end: toRfc3339(end, timeZone),
      timeZone,
      notifyGuests: input.notifyGuests,
      description: description(event?.description ?? '', ctx, ref),
    });
    return {
      modelText: `Moved "${event?.title ?? 'the event'}" to ${input.newStart.replace('T', ' ')}${input.notifyGuests ? '; guests were notified' : '; guests were not emailed'}.`,
      outcome: { eventId: input.eventId, ref },
      result: {
        kind: 'calendar_event',
        title: `Moved “${event?.title ?? 'event'}”`,
        url: moved.link ?? event?.link ?? null,
        provider: 'googlecalendar',
      },
    };
  },

  async reconcile(_input, ctx, ref) {
    return (await eventWithMarkerExists(requireCalendar(ctx).target, ref)) ? 'done' : 'not_run';
  },
};
