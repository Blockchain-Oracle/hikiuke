'use client';

import { queryKeys } from '@hikiuke/api-client/keys';
import type { TodayView } from '@hikiuke/api-client/types';
import { useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { CalendarDays, CircleCheck, Inbox, Repeat, ShieldCheck } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { QuestionCard } from '@/components/receipts/question-card';
import { Receipt } from '@/components/receipts/receipt';
import { useUser } from '@/components/shell/user-context';
import { Skeleton } from '@/components/ui/skeleton';
import { useNeedsYou } from '@/hooks/use-run';
import { useThreads } from '@/hooks/use-threads';
import { clockTime } from '@/lib/format';
import { api } from '@/lib/web-api';
import { WorkingDots } from '../list/thread-row';
import { useSettingsStack } from '../settings/settings-context';
import { ThreadAvatar } from '../thread-avatar';

const NOW_TICK_MS = 60_000;

function Section({
  title,
  count,
  tone,
  children,
}: {
  title: string;
  count?: number;
  tone?: 'needs-you' | 'running';
  children: ReactNode;
}) {
  return (
    <section className="mb-5">
      <h3 className="mb-2 flex items-center gap-2 px-1 text-[13px] font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
        {count !== undefined && count > 0 && (
          <span
            className={cn(
              'rounded-full px-1.5 text-[11px] font-bold text-white',
              tone === 'needs-you' ? 'bg-needs-you' : 'bg-running',
            )}
          >
            {count}
          </span>
        )}
      </h3>
      {children}
    </section>
  );
}

function Quiet({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-center gap-2 rounded-2xl bg-panel-raised px-3.5 py-3 text-[14px] text-muted-foreground">
      {children}
    </p>
  );
}

function useToday() {
  const user = useUser();
  return useQuery({
    queryKey: queryKeys.today(user.id),
    queryFn: api.today,
    refetchInterval: NOW_TICK_MS,
  });
}

interface DayEntry {
  key: string;
  at: Date;
  title: string;
  detail: string;
  kind: 'event' | 'routine';
  href?: string;
}

function dayEntries(today: TodayView, timeZone: string): DayEntry[] {
  const entries: DayEntry[] = [
    ...today.calendar.events
      .filter((e) => !e.allDay)
      .map((e) => ({
        key: `e-${e.id}`,
        at: new Date(e.start),
        title: e.title,
        detail: `${clockTime(e.start, timeZone)} – ${clockTime(e.end, timeZone)}`,
        kind: 'event' as const,
        href: e.link ?? undefined,
      })),
    ...today.schedule.map((s) => ({
      key: `r-${s.id}`,
      at: new Date(s.at),
      title: s.name,
      detail: `${clockTime(s.at, timeZone)} · runs by itself`,
      kind: 'routine' as const,
    })),
  ];
  return entries.sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** A vertical day from now to midnight: calendar events and the agent's own schedule, merged. */
function YourDay({ today }: { today: TodayView }) {
  const settings = useSettingsStack();
  const entries = dayEntries(today, today.timeZone);
  const now = Date.now();
  const allDay = today.calendar.events.filter((e) => e.allDay);
  return (
    <div className="rounded-2xl bg-panel-raised p-3">
      {allDay.map((e) => (
        <p
          key={e.id}
          className="mb-2 rounded-xl bg-[var(--accent-color)]/12 px-3 py-1.5 text-[13px] font-medium"
        >
          All day · {e.title}
        </p>
      ))}
      {entries.length === 0 ? (
        <p className="px-1 py-1 text-[14px] text-muted-foreground">Nothing else scheduled today.</p>
      ) : (
        <ol className="relative space-y-1 pl-4">
          <span className="absolute top-1 bottom-1 left-[5px] w-px bg-border" aria-hidden="true" />
          {entries.map((entry, i) => {
            const past = entry.at.getTime() < now;
            const nowLineHere = !past && (i === 0 || (entries[i - 1]?.at.getTime() ?? 0) < now);
            const content = (
              <div
                className={cn(
                  'rounded-xl px-2.5 py-1.5',
                  past && 'opacity-50',
                  entry.href && 'hover:bg-foreground/[0.04]',
                )}
              >
                <p className="flex items-center gap-1.5 text-[14px] font-medium">
                  {entry.kind === 'event' ? (
                    <Image src="/logos/googlecalendar.svg" alt="" width={14} height={14} />
                  ) : (
                    <Repeat className="size-3.5 text-[var(--accent-color)]" />
                  )}
                  <span className="truncate">{entry.title}</span>
                </p>
                <p className="text-[12.5px] text-muted-foreground">{entry.detail}</p>
              </div>
            );
            return (
              <li key={entry.key} className="relative">
                {nowLineHere && (
                  <div className="-ml-4 mb-1 flex items-center gap-1.5" title="Now">
                    <span className="size-2.5 rounded-full bg-failed" />
                    <span className="h-px flex-1 bg-failed/60" />
                    <span className="text-[11px] font-semibold text-failed">now</span>
                  </div>
                )}
                <span
                  className={cn(
                    'absolute top-3 -left-[14px] size-2 rounded-full',
                    entry.kind === 'event' ? 'bg-running' : 'bg-[var(--accent-color)]',
                  )}
                />
                {entry.href ? (
                  <a href={entry.href} target="_blank" rel="noreferrer">
                    {content}
                  </a>
                ) : (
                  content
                )}
              </li>
            );
          })}
        </ol>
      )}
      {!today.calendar.connected && (
        <button
          type="button"
          onClick={() => settings.openSettings('connections')}
          className="mt-2 flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium text-[var(--accent-color)] hover:bg-foreground/[0.04]"
        >
          <CalendarDays className="size-4" />
          Connect Google Calendar to see your meetings here
        </button>
      )}
      {today.calendar.connected && !today.calendar.ok && (
        <p className="mt-2 px-2.5 text-[12.5px] text-muted-foreground">
          Couldn't read your calendar just now. It tries again in a minute.
        </p>
      )}
      {today.watching.length > 0 && (
        <p className="mt-2 flex items-start gap-1.5 px-2.5 text-[12.5px] text-muted-foreground">
          <Repeat className="mt-0.5 size-3.5 shrink-0" />
          Always on: {today.watching.map((w) => w.name).join(', ')}
        </p>
      )}
    </div>
  );
}

const FILED_ORDER = [
  'codes_and_sign_ins',
  'newsletters',
  'promotions',
  'receipts',
  'service_notices',
  'cold_pitches',
];
const FILED_LABEL: Record<string, string> = {
  codes_and_sign_ins: 'codes and sign-ins',
  newsletters: 'newsletters',
  promotions: 'promotions',
  receipts: 'receipts',
  service_notices: 'service notices',
  cold_pitches: 'cold pitches',
};

/** The right rail beside your agent (messenger.md §6). */
export function TodayRail() {
  const needs = useNeedsYou();
  const threads = useThreads().data?.threads ?? [];
  const today = useToday();
  const working = threads.filter((t) => t.kind !== 'agent' && t.active > 0 && t.waiting === 0);
  const waitingCount = (needs.data?.waiting.length ?? 0) + (needs.data?.questions.length ?? 0);

  const filedTotal = Object.values(today.data?.filed ?? {}).reduce((a, b) => a + b, 0);
  const counts = today.data?.outcomes.counts ?? {};
  const doneCount = (counts.succeeded ?? 0) + (counts.partly_done ?? 0);

  return (
    <div>
      <Section title="Waiting for you" count={waitingCount} tone="needs-you">
        {needs.isPending ? (
          <Skeleton className="h-24 rounded-2xl" />
        ) : waitingCount === 0 ? (
          <Quiet>
            <ShieldCheck className="size-4 text-done" />
            Nothing waits on you.
          </Quiet>
        ) : (
          <div className="space-y-2.5">
            {needs.data?.waiting.map((approval) => (
              <div key={approval.id} className="overflow-hidden rounded-2xl bg-panel-raised">
                <Receipt approval={approval} showRunLink runTitle={approval.run.triggerSummary} />
              </div>
            ))}
            {needs.data?.questions.map((question) => (
              <div key={question.id} className="overflow-hidden rounded-2xl bg-panel-raised">
                <QuestionCard question={question} runTitle={question.run.triggerSummary} />
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title="Working now" count={working.length} tone="running">
        {working.length === 0 ? (
          <Quiet>Nothing is running. Hand over a job and it shows up here.</Quiet>
        ) : (
          <ul className="space-y-1.5">
            {working.map((t) => (
              <li key={t.id}>
                <Link
                  href={`/t/${t.id}`}
                  className="flex items-center gap-3 rounded-2xl bg-panel-raised p-2.5 hover:bg-foreground/[0.06]"
                >
                  <ThreadAvatar avatar={t.avatar} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-semibold">{t.title}</p>
                    <p className="flex items-center gap-1.5 truncate text-[12.5px] text-muted-foreground">
                      <WorkingDots className="text-[var(--accent-color)]" />
                      <span className="truncate">{t.preview.text}</span>
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Your day">
        {today.data ? <YourDay today={today.data} /> : <Skeleton className="h-28 rounded-2xl" />}
      </Section>

      {today.data && (doneCount > 0 || (counts.failed ?? 0) > 0 || (counts.stopped ?? 0) > 0) && (
        <Section title="Last 24 hours">
          <div className="rounded-2xl bg-panel-raised p-3">
            <p className="mb-2 text-[14px]">
              <span className="font-semibold text-done">{doneCount} done</span>
              {(counts.stopped ?? 0) > 0 && <span> · {counts.stopped} stopped</span>}
              {(counts.failed ?? 0) > 0 && (
                <span className="text-failed"> · {counts.failed} couldn't finish</span>
              )}
            </p>
            <ul className="space-y-1">
              {today.data.outcomes.done.map((d) => (
                <li key={d.runId}>
                  <Link
                    href={d.threadId ? `/t/${d.threadId}` : '/home'}
                    className="flex items-start gap-2 rounded-xl px-1.5 py-1 hover:bg-foreground/[0.04]"
                  >
                    <CircleCheck className="mt-0.5 size-4 shrink-0 text-done" />
                    <span className="min-w-0">
                      <span className="block truncate text-[13.5px] font-medium">{d.title}</span>
                      <span className="line-clamp-1 text-[12.5px] text-muted-foreground">
                        {d.summary}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </Section>
      )}

      {filedTotal > 0 && today.data && (
        <Section title="Filed quietly">
          <Quiet>
            <Inbox className="size-4 shrink-0" />
            <span>
              {filedTotal} {filedTotal === 1 ? 'email' : 'emails'} filed without bothering you:{' '}
              {FILED_ORDER.filter((k) => today.data?.filed[k])
                .map((k) => `${today.data?.filed[k]} ${FILED_LABEL[k]}`)
                .join(', ')}
              .
            </span>
          </Quiet>
        </Section>
      )}
    </div>
  );
}
