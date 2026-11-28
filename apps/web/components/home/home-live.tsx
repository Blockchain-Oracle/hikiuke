'use client';

import { receiptHeadline } from '@hikiuke/core/receipts';
import { CircleCheck, MessageCircleQuestion, Moon, ShieldAlert, Stamp } from 'lucide-react';
import Link from 'next/link';
import { EmptyState } from '@/components/page/empty-state';
import { Section } from '@/components/page/section';
import { RunRow } from '@/components/runs/run-row';
import { useNeedsYou, useRuns } from '@/hooks/use-run';
import { timeLeft } from '@/lib/format';

const HOME_NEEDS_YOU_ROWS = 3;
const HOME_RECENT_RUNS = 5;

/** Home's "Needs you": the newest few things waiting, each opening its decision. */
export function HomeNeedsYou() {
  const { data } = useNeedsYou();
  const rows = [
    ...(data?.waiting ?? []).map((a) => ({
      id: a.id,
      href: `/runs/${a.runId}` as const,
      icon: Stamp,
      text: receiptHeadline(a.preview),
      meta: `Expires ${timeLeft(a.expiresAt)}`,
    })),
    ...(data?.questions ?? []).map((q) => ({
      id: q.id,
      href: `/runs/${q.runId}` as const,
      icon: MessageCircleQuestion,
      text: q.prompt,
      meta: 'A question',
    })),
    ...(data?.notices ?? []).map((n) => ({
      id: n.id,
      href: '/needs-you' as const,
      icon: ShieldAlert,
      text: n.title,
      meta: 'FYI',
    })),
  ];
  const total = rows.length;

  return (
    <Section title="Needs you" count={total} tone="needs-you">
      {total === 0 ? (
        <EmptyState
          compact
          icon={CircleCheck}
          title="Nothing needs you"
          body="Decisions, sign-ins and questions show up here and on your phone."
        />
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-needs-you/35 bg-card">
          {rows.slice(0, HOME_NEEDS_YOU_ROWS).map((row) => {
            const Icon = row.icon;
            return (
              <li key={row.id}>
                <Link
                  href={row.href}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/50"
                >
                  <Icon className="size-4 shrink-0 text-needs-you" />
                  <span className="min-w-0 flex-1 truncate text-[14px]">{row.text}</span>
                  <span className="shrink-0 text-[12px] text-text-3">{row.meta}</span>
                </Link>
              </li>
            );
          })}
          {total > HOME_NEEDS_YOU_ROWS && (
            <li>
              <Link
                href="/needs-you"
                className="block px-4 py-2.5 text-[13px] text-muted-foreground hover:text-foreground"
              >
                See all {total}
              </Link>
            </li>
          )}
        </ul>
      )}
    </Section>
  );
}

/** Home's "While you were away": the latest runs, live. */
export function HomeRecentRuns() {
  const { data } = useRuns();
  const runs = data?.runs ?? [];
  return (
    <Section title="While you were away">
      {runs.length === 0 ? (
        <EmptyState
          compact
          icon={Moon}
          title="Nothing has run yet"
          body="What I finish while you're away gathers here, linked to what I touched."
        />
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {runs.slice(0, HOME_RECENT_RUNS).map((run) => (
            <RunRow key={run.id} run={run} />
          ))}
        </ul>
      )}
    </Section>
  );
}
