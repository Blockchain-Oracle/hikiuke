/**
 * Acting on a card the owner tapped (notice-and-suggest.md, PLAN M7). The card is read again from
 * the database, so the values that run are the ones the owner saw, never the client's copy. Each
 * act is recorded as a run in the audit trail.
 */

import 'server-only';

import { QUEUES } from '@hikiuke/core/queues';
import type { CardOutcome, StoredCard } from '@hikiuke/core/suggestions';
import { localToInstant } from '@hikiuke/core/zoned-time';
import { getActiveConnection } from '@hikiuke/db/queries/connections';
import { appendEvents } from '@hikiuke/db/queries/events';
import { getAgentNote, updateAgentNote } from '@hikiuke/db/queries/notes';
import { createRun, transitionRun } from '@hikiuke/db/queries/runs';
import { ensureAgentThread } from '@hikiuke/db/queries/threads';
import { getSender } from '@hikiuke/db/queue';
import { createEvent } from '@hikiuke/integrations/calendar';
import { advance } from './queue.ts';
import { refuseNewRun } from './run-gate.ts';

const MS_PER_MINUTE = 60_000;

export type CardActResult =
  | { ok: true; outcome: CardOutcome }
  | { ok: false; status: number; code: string; message: string };

const fail = (status: number, code: string, message: string): CardActResult => ({
  ok: false,
  status,
  code,
  message,
});

/** A finished run in the Hikiuke chat recording what the owner did and what happened. */
async function audit(
  userId: string,
  summary: string,
  events: Array<{ kind: 'decided' | 'called' | 'got'; payload: Record<string, unknown> }>,
) {
  const thread = await ensureAgentThread(userId);
  const run = await createRun({
    userId,
    source: 'suggestion',
    request: summary,
    triggerSummary: summary,
    threadId: thread.id,
  });
  await appendEvents({ id: run.id, userId }, events);
  await transitionRun(run.id, ['queued'], 'succeeded', { endedAt: new Date(), summary });
}

export async function actOnCard(
  userId: string,
  noteId: string,
  index: number,
  action: 'accept' | 'dismiss',
): Promise<CardActResult> {
  const note = await getAgentNote(userId, noteId);
  const cards = (note?.data.cards as StoredCard[] | undefined) ?? [];
  const card = cards[index];
  if (note?.kind !== 'suggestion' || !card) {
    return fail(
      404,
      'not_found',
      "This suggestion doesn't exist, or it belongs to another account.",
    );
  }
  if (card.outcome.state !== 'open') {
    return fail(409, 'already_handled', 'This suggestion was already handled.');
  }

  const save = async (outcome: CardOutcome) => {
    const next = cards.map((c, i) => (i === index ? { ...c, outcome } : c));
    await updateAgentNote(userId, noteId, { data: { ...note.data, cards: next } });
    return { ok: true as const, outcome };
  };
  if (action === 'dismiss') return save({ state: 'dismissed' });

  const source = note.data.source as { subject?: string } | undefined;
  const fromEmail = source?.subject ? ` from the email "${source.subject}"` : '';

  if (card.kind === 'calendar_event') {
    const calendar = await getActiveConnection(userId, 'googlecalendar');
    if (!calendar) {
      return fail(409, 'not_connected:googlecalendar', 'Connect Google Calendar to add it.');
    }
    const start = localToInstant(card.start.local, card.start.timeZone);
    const end = localToInstant(card.end.local, card.end.timeZone);
    const durationMinutes = Math.max(
      1,
      Math.round((end.getTime() - start.getTime()) / MS_PER_MINUTE),
    );
    const values = {
      title: card.title,
      start: card.start.local,
      durationMinutes,
      timeZone: card.start.timeZone,
      attendees: [],
      description: `${card.why}\n\nAdded by Hikiuke${fromEmail}.`,
      notifyGuests: false,
      meetLink: false,
      location: card.location,
    };
    try {
      const added = await createEvent({ userId, connectedAccountId: calendar.externalId }, values);
      await audit(userId, `Added to your calendar: ${card.title}`, [
        {
          kind: 'decided',
          payload: { text: 'You tapped Add to calendar on a suggestion', values },
        },
        { kind: 'called', payload: { tool: 'calendar_create_event', text: 'Adding the event' } },
        {
          kind: 'got',
          payload: { tool: 'calendar_create_event', text: 'Added', link: added.link },
        },
      ]);
      return save({ state: 'added', link: added.link });
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Google Calendar did not answer.';
      return fail(502, 'calendar_failed', `Couldn't add it: ${reason}`);
    }
  }

  if (card.kind === 'reminder') {
    const at = localToInstant(card.at.local, card.at.timeZone);
    if (at.getTime() <= Date.now()) return fail(409, 'past', 'That moment has already passed.');
    await (await getSender()).send(QUEUES.cardDue, { userId, noteId, index }, { startAfter: at });
    await audit(userId, `Reminder set: ${card.text}`, [
      { kind: 'decided', payload: { text: 'You tapped Remind me on a suggestion', at: card.at } },
    ]);
    return save({ state: 'scheduled', at: at.toISOString() });
  }

  // A job: now, or at the time it makes sense.
  const later = card.startAt ? localToInstant(card.startAt.local, card.startAt.timeZone) : null;
  if (later && later.getTime() > Date.now()) {
    await (await getSender()).send(
      QUEUES.cardDue,
      { userId, noteId, index },
      { startAfter: later },
    );
    await audit(userId, `Planned: ${card.title}`, [
      {
        kind: 'decided',
        payload: {
          text: 'You tapped Do it on a suggestion',
          request: card.request,
          at: card.startAt,
        },
      },
    ]);
    return save({ state: 'planned', at: later.toISOString() });
  }
  const refused = await refuseNewRun(userId);
  if (refused) {
    const body = (await refused.json()) as { error?: { code?: string; message?: string } };
    return fail(409, body.error?.code ?? 'refused', body.error?.message ?? "It couldn't start.");
  }
  const run = await createRun({
    userId,
    source: 'suggestion',
    request: card.request,
    triggerSummary: card.title,
  });
  await advance(run.id);
  return save({ state: 'started', threadId: run.threadId });
}
