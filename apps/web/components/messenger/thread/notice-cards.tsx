'use client';

import { queryKeys } from '@hikiuke/api-client/keys';
import type { CardOutcome, StoredCard, ZonedTime } from '@hikiuke/core/suggestions';
import { localToInstant } from '@hikiuke/core/zoned-time';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import {
  AlertTriangle,
  ArrowUpRight,
  BellRing,
  BriefcaseBusiness,
  CalendarCheck2,
  Check,
  Clock,
  MapPin,
} from 'lucide-react';
import Link from 'next/link';
import { type ReactNode, useState } from 'react';
import { toast } from 'sonner';
import { useUser } from '@/components/shell/user-context';
import { useSettingsStack } from '../settings/settings-context';

/** "Africa/Lagos" -> "Lagos": how people name a time zone. */
function zoneCity(timeZone: string) {
  return (timeZone.split('/').at(-1) ?? timeZone).replaceAll('_', ' ');
}

/** "Fri 12 Dec, 23:05" in the zone the time belongs to, with its city when zones differ. */
function wallClock(time: ZonedTime, withZone: boolean) {
  const at = localToInstant(time.local, time.timeZone);
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone: time.timeZone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(at);
  return withZone ? `${clock} ${zoneCity(time.timeZone)}` : clock;
}

/** The same instant on the owner's clock. */
function onYourClock(time: ZonedTime, timeZone: string) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(localToInstant(time.local, time.timeZone));
}

function dateTile(time: ZonedTime) {
  const at = localToInstant(time.local, time.timeZone);
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-GB', { timeZone: time.timeZone, ...options }).format(at);
  return { month: part({ month: 'short' }).toUpperCase(), day: part({ day: 'numeric' }) };
}

interface ActError extends Error {
  code?: string;
}

async function act(noteId: string, index: number, action: 'accept' | 'dismiss') {
  const response = await fetch(`/api/v1/notes/${noteId}/cards/${index}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action }),
  });
  const body = (await response.json().catch(() => null)) as {
    outcome?: CardOutcome;
    error?: { code?: string; message?: string };
  } | null;
  if (!response.ok || !body?.outcome) {
    const error: ActError = new Error(body?.error?.message ?? 'It did not go through.');
    error.code = body?.error?.code;
    throw error;
  }
  return body.outcome;
}

/**
 * Cards the agent suggests after noticing something in an email (PLAN M7): an event to put on the
 * calendar, a reminder, a job. The model chose them; each type has one look and one action, and a
 * tap is the owner's approval of exactly what the card shows.
 */
export function NoticeCards({
  noteId,
  cards,
  calendarConnected,
}: {
  noteId: string;
  cards: StoredCard[];
  calendarConnected: boolean;
}) {
  const user = useUser();
  const queryClient = useQueryClient();
  const settings = useSettingsStack();
  const [outcomes, setOutcomes] = useState<CardOutcome[]>(() => cards.map((c) => c.outcome));
  const [needsCalendar, setNeedsCalendar] = useState(false);
  const mutation = useMutation({
    mutationFn: ({ index, action }: { index: number; action: 'accept' | 'dismiss' }) =>
      act(noteId, index, action),
    onSuccess: (outcome, { index }) => {
      setOutcomes((prev) => prev.map((o, i) => (i === index ? outcome : o)));
      void queryClient.invalidateQueries({ queryKey: queryKeys.threads(user.id) });
    },
    onError: (error: ActError) => {
      if (error.code === 'not_connected:googlecalendar') {
        setNeedsCalendar(true);
        return;
      }
      toast.error("That didn't go through", { description: error.message });
    },
  });
  const busy = (index: number) => mutation.isPending && mutation.variables?.index === index;

  return (
    <ul className="mt-2.5 space-y-2">
      {cards.map((card, index) => {
        const outcome = outcomes[index] ?? card.outcome;
        if (outcome.state === 'dismissed') return null;
        const accept = () => mutation.mutate({ index, action: 'accept' });
        const dismiss = () => mutation.mutate({ index, action: 'dismiss' });
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: a note's cards never reorder
          <li key={index} className="overflow-hidden rounded-2xl bg-foreground/[0.05]">
            {card.kind === 'calendar_event' && (
              <CardBody
                lead={<DateTile time={card.start} />}
                title={card.title}
                lines={[
                  <Line key="when" icon={Clock}>
                    {wallClock(card.start, card.start.timeZone !== card.end.timeZone)} →{' '}
                    {wallClock(card.end, card.start.timeZone !== card.end.timeZone)}
                  </Line>,
                  card.start.timeZone !== user.timeZone ? (
                    <Line key="yours" icon={Clock} faint>
                      Your time: {onYourClock(card.start, user.timeZone)} →{' '}
                      {onYourClock(card.end, user.timeZone)}
                    </Line>
                  ) : null,
                  card.location ? (
                    <Line key="where" icon={MapPin}>
                      {card.location}
                    </Line>
                  ) : null,
                  card.overlaps ? (
                    <Line key="clash" icon={AlertTriangle} warn>
                      Overlaps with “{card.overlaps}”
                    </Line>
                  ) : calendarConnected && outcome.state === 'open' ? (
                    <Line key="free" icon={Check} faint>
                      Not on your calendar yet
                    </Line>
                  ) : null,
                ]}
              />
            )}
            {card.kind === 'reminder' && (
              <CardBody
                lead={<IconTile icon={BellRing} />}
                title={card.text}
                lines={[
                  <Line key="at" icon={Clock}>
                    {wallClock(card.at, card.at.timeZone !== user.timeZone)}
                  </Line>,
                ]}
              />
            )}
            {card.kind === 'job' && (
              <CardBody
                lead={<IconTile icon={BriefcaseBusiness} />}
                title={card.title}
                lines={[
                  <p
                    key="req"
                    className="line-clamp-3 text-[13px] leading-snug text-muted-foreground"
                  >
                    {card.request}
                  </p>,
                  card.startAt ? (
                    <Line key="when" icon={Clock}>
                      Starts {wallClock(card.startAt, card.startAt.timeZone !== user.timeZone)}
                    </Line>
                  ) : null,
                ]}
              />
            )}
            <Footer
              outcome={outcome}
              busy={busy(index)}
              label={
                card.kind === 'calendar_event'
                  ? 'Add to calendar'
                  : card.kind === 'reminder'
                    ? 'Remind me'
                    : card.startAt
                      ? 'Plan it'
                      : 'Do it'
              }
              // Asks to connect only when the server says so: it may have been connected since.
              needsCalendar={card.kind === 'calendar_event' && needsCalendar}
              onConnectCalendar={() => settings.openSettings('connections')}
              onAccept={accept}
              onDismiss={dismiss}
            />
          </li>
        );
      })}
    </ul>
  );
}

function DateTile({ time }: { time: ZonedTime }) {
  const { month, day } = dateTile(time);
  return (
    <div className="flex w-12 shrink-0 flex-col overflow-hidden rounded-xl bg-panel text-center shadow-sm">
      <span className="bg-[var(--accent-color)] py-0.5 text-[10px] font-bold tracking-wide text-white">
        {month}
      </span>
      <span className="py-1 text-[19px] leading-none font-semibold">{day}</span>
    </div>
  );
}

function IconTile({ icon: Icon }: { icon: typeof Clock }) {
  return (
    <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-panel text-[var(--accent-color)] shadow-sm">
      <Icon className="size-5.5" />
    </div>
  );
}

function CardBody({ lead, title, lines }: { lead: ReactNode; title: string; lines: ReactNode[] }) {
  return (
    <div className="flex gap-3 p-3">
      {lead}
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-[14.5px] leading-snug font-semibold">{title}</p>
        {lines}
      </div>
    </div>
  );
}

function Line({
  icon: Icon,
  children,
  faint,
  warn,
}: {
  icon: typeof Clock;
  children: ReactNode;
  faint?: boolean;
  warn?: boolean;
}) {
  return (
    <p
      className={cn(
        'flex items-start gap-1.5 text-[13px] leading-snug',
        warn ? 'text-amber-700 dark:text-amber-400' : faint ? 'text-muted-foreground' : '',
      )}
    >
      <Icon className="mt-[2px] size-3.5 shrink-0" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

function Footer({
  outcome,
  busy,
  label,
  needsCalendar,
  onConnectCalendar,
  onAccept,
  onDismiss,
}: {
  outcome: CardOutcome;
  busy: boolean;
  label: string;
  needsCalendar: boolean;
  onConnectCalendar: () => void;
  onAccept: () => void;
  onDismiss: () => void;
}) {
  const done = (children: ReactNode) => (
    <div className="flex items-center gap-1.5 border-t border-border/60 px-3 py-2 text-[13px] font-semibold text-done">
      <CalendarCheck2 className="size-4" />
      {children}
    </div>
  );
  if (outcome.state === 'added')
    return done(
      outcome.link ? (
        <a
          href={outcome.link}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 hover:underline"
        >
          Added · Open in Google Calendar <ArrowUpRight className="size-3.5" />
        </a>
      ) : (
        'Added to your calendar'
      ),
    );
  if (outcome.state === 'scheduled' || outcome.state === 'planned') {
    const when = new Date(outcome.at).toLocaleString('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
    return done(
      outcome.state === 'scheduled' ? `I'll remind you ${when}` : `I'll start it ${when}`,
    );
  }
  if (outcome.state === 'started')
    return done(
      outcome.threadId ? (
        <Link
          href={`/t/${outcome.threadId}`}
          className="inline-flex items-center gap-1 hover:underline"
        >
          Started · Open the job <ArrowUpRight className="size-3.5" />
        </Link>
      ) : (
        'Started'
      ),
    );
  return (
    <div className="flex items-center gap-2 border-t border-border/60 px-3 py-2">
      {needsCalendar ? (
        <button
          type="button"
          onClick={onConnectCalendar}
          className="rounded-full bg-[var(--accent-color)] px-3.5 py-1.5 text-[13px] font-semibold text-white"
        >
          Connect Google Calendar to add it
        </button>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={onAccept}
          className="rounded-full bg-[var(--accent-color)] px-3.5 py-1.5 text-[13px] font-semibold text-white disabled:opacity-60"
        >
          {busy ? 'Working…' : label}
        </button>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={onDismiss}
        className="rounded-full px-3 py-1.5 text-[13px] font-medium text-muted-foreground hover:bg-foreground/[0.06]"
      >
        Not now
      </button>
    </div>
  );
}
