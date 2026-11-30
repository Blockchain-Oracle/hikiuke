'use client';

import type { ThreadListItem } from '@hikiuke/api-client/types';
import type { RunSource } from '@hikiuke/core/runs';
import type { Route } from 'next';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

/** How long a new row glows in the list. */
const ARRIVAL_GLOW_MS = 4_000;
/** Only threads whose first job started this recently are new (not unarchived or restored). */
const ARRIVAL_WINDOW_MS = 2 * 60_000;
const TITLES_IN_ONE_NOTICE = 3;

const ORIGIN: Record<RunSource, string> = {
  hand_over: 'Working on it now',
  voice: 'From your call, working on it now',
  routine: 'A routine started it',
  suggestion: 'Started from a suggestion',
  trap_pack: 'Trap Pack run',
  agent: 'Hikiuke opened it from another job',
};

function isFresh(thread: ThreadListItem): boolean {
  const started = thread.latestRun?.createdAt;
  return (
    thread.kind === 'job' &&
    started !== undefined &&
    Date.now() - new Date(started).getTime() < ARRIVAL_WINDOW_MS
  );
}

/**
 * Threads that appear while you're looking elsewhere (a job from a call, a routine, the agent's own
 * hand-off) arrive visibly: the row glows for a moment, and one notice offers to open it.
 * Returns the ids glowing right now.
 */
export function useThreadArrivals(threads: readonly ThreadListItem[] | undefined) {
  const router = useRouter();
  const pathname = usePathname();
  const known = useRef<Set<string> | null>(null);
  const [arrived, setArrived] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    if (!threads) return;
    // The first list is what was already there.
    if (!known.current) {
      known.current = new Set(threads.map((t) => t.id));
      return;
    }
    const seen = known.current;
    const fresh = threads.filter((t) => !seen.has(t.id) && isFresh(t));
    for (const t of threads) seen.add(t.id);
    if (fresh.length === 0) return;

    const ids = fresh.map((t) => t.id);
    setArrived((now) => new Set([...now, ...ids]));
    setTimeout(
      () => setArrived((now) => new Set([...now].filter((id) => !ids.includes(id)))),
      ARRIVAL_GLOW_MS,
    );

    const elsewhere = fresh.filter((t) => pathname !== `/t/${t.id}`);
    const first = elsewhere[0];
    if (!first) return;
    if (elsewhere.length === 1) {
      toast(`New thread · ${first.title}`, {
        description: first.latestRun ? ORIGIN[first.latestRun.source] : undefined,
        action: { label: 'Open', onClick: () => router.push(`/t/${first.id}` as Route) },
      });
    } else {
      toast(`${elsewhere.length} new threads`, {
        description: elsewhere
          .slice(0, TITLES_IN_ONE_NOTICE)
          .map((t) => t.title)
          .join(' · '),
      });
    }
  }, [threads, pathname, router]);

  return arrived;
}
