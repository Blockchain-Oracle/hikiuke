/**
 * The second look at an email after triage (notice-and-suggest.md, PLAN M7): read it, screen it,
 * ask for cards, drop any calendar card that's already on the calendar, and post what's left as
 * one note in the Hikiuke chat. Nothing is done until the owner taps a card.
 */

import { inspectForInstructions } from '@hikiuke/agent/inspect';
import { noticeMail } from '@hikiuke/agent/notice/notice-mail';
import type { CalendarCard, StoredCard, SuggestionCard } from '@hikiuke/core/suggestions';
import { localToInstant } from '@hikiuke/core/zoned-time';
import { getActiveConnection } from '@hikiuke/db/queries/connections';
import { insertAgentNote } from '@hikiuke/db/queries/notes';
import { getOwner } from '@hikiuke/db/queries/owner';
import { type CalendarEvent, listEvents } from '@hikiuke/integrations/calendar';
import { readThread } from '@hikiuke/integrations/gmail';

export interface MailNoticeJob {
  readonly userId: string;
  readonly mailItemId: string;
  readonly threadRef: string;
  readonly subject: string;
  readonly from: string | null;
  /** A job is already working on this email. */
  readonly jobRunning: boolean;
}

/** How close an existing event must start to count as "already there". */
const SAME_EVENT_WINDOW_MS = 90 * 60 * 1000;
/** Words shorter than this, or common ones, don't make two titles the same event. */
const MIN_WORD_CHARS = 3;
const COMMON_WORDS = new Set(['the', 'and', 'with', 'for', 'your', 'from', 'meeting', 'call']);

function words(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= MIN_WORD_CHARS && !COMMON_WORDS.has(w)),
  );
}

/** Checks the owner's calendar: drops the card if it's there, notes what it overlaps if not. */
async function checkCalendar(
  card: CalendarCard,
  events: readonly CalendarEvent[],
): Promise<CalendarCard | null> {
  const start = localToInstant(card.start.local, card.start.timeZone).getTime();
  const end = localToInstant(card.end.local, card.end.timeZone).getTime();
  const mine = words(card.title);
  for (const event of events) {
    const eventStart = new Date(event.start).getTime();
    const shared = [...words(event.title)].some((w) => mine.has(w));
    if (shared && Math.abs(eventStart - start) <= SAME_EVENT_WINDOW_MS) return null;
  }
  const clash = events.find((event) => {
    const s = new Date(event.start).getTime();
    const e = new Date(event.end).getTime();
    return s < end && e > start;
  });
  return { ...card, overlaps: clash?.title ?? null };
}

export async function noticeNewMail(job: MailNoticeJob): Promise<void> {
  const [owner, gmail, calendar] = await Promise.all([
    getOwner(job.userId),
    getActiveConnection(job.userId, 'gmail'),
    getActiveConnection(job.userId, 'googlecalendar'),
  ]);
  if (!owner || !gmail) return;
  const target = { userId: job.userId, connectedAccountId: gmail.externalId };
  const thread = await readThread(target, job.threadRef);
  const message = thread.messages.at(-1);
  if (!message) return;

  // The email is someone else's text: if it tries to instruct an assistant, no cards at all.
  const screen = await inspectForInstructions([message.text, message.htmlOnlyText ?? '']);
  if (screen.flagged) return;

  const timeZone = owner.timezone ?? 'UTC';
  const { cards, costMicros } = await noticeMail({
    from: message.from,
    subject: message.subject || job.subject,
    text: message.text,
    owner: { name: owner.name, timeZone },
    jobRunning: job.jobRunning,
  });
  if (cards.length === 0) return;

  const kept: SuggestionCard[] = [];
  for (const card of cards) {
    if (card.kind !== 'calendar_event' || !calendar) {
      kept.push(card);
      continue;
    }
    const from = localToInstant(card.start.local, card.start.timeZone);
    const to = localToInstant(card.end.local, card.end.timeZone);
    const events = await listEvents(
      { userId: job.userId, connectedAccountId: calendar.externalId },
      {
        from: new Date(from.getTime() - SAME_EVENT_WINDOW_MS),
        to: new Date(to.getTime() + SAME_EVENT_WINDOW_MS),
        timeZone,
      },
    ).catch(() => []);
    const checked = await checkCalendar(card, events);
    if (checked) kept.push(checked);
  }
  if (kept.length === 0) return;

  const stored: StoredCard[] = kept.map((card) => ({ ...card, outcome: { state: 'open' } }));
  await insertAgentNote({
    userId: job.userId,
    kind: 'suggestion',
    body: kept[0]?.why ?? job.subject,
    data: {
      cards: stored,
      source: { subject: job.subject, from: job.from, mailItemId: job.mailItemId },
      calendarConnected: Boolean(calendar),
      costMicros: costMicros + screen.costMicros,
    },
  });
}
