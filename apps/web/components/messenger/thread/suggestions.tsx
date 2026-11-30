'use client';

import type { ThreadDetail } from '@hikiuke/api-client/types';
import { type Attachment, ownerMessage } from '@hikiuke/core/attachments';
import { useMutation } from '@tanstack/react-query';
import { BookOpen, Globe, Loader2, Plane, Repeat, RotateCcw, Search, X } from 'lucide-react';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

/** When a new daily job runs unless the owner picks another time. */
const DEFAULT_DAILY_TIME = '08:00';
/** Jobs the owner asked for themselves; a routine's own run is already daily. */
const REPEATABLE_SOURCES = new Set(['hand_over', 'voice', 'suggestion']);

/** Jobs that work before any account is connected: search, read, browse, compare. */
const STARTERS = [
  {
    icon: BookOpen,
    label: 'Research with sources',
    text: 'Find three recent papers on how AI agents resist prompt injection, and summarise each with a link',
  },
  {
    icon: Globe,
    label: 'Compare on real sites',
    text: 'Compare the yearly price of Notion Plus, Obsidian Sync and Evernote Personal on their own pricing pages',
  },
  {
    icon: Search,
    label: 'Catch me up',
    text: "What's on the Hacker News front page today about AI agents? Give me the three worth reading",
  },
  {
    icon: Plane,
    label: 'Plan a trip',
    text: 'Find the cheapest direct flights from London to Lagos between 12 and 19 December',
  },
] as const;

/**
 * Chips above the composer (Wabi): starters in an empty agent thread, Run again on a finished job.
 * They go away once the conversation has started (Abu, Nov 27).
 */
export function Suggestions({
  detail,
  started,
  onPick,
  onRunAgain,
}: {
  detail: ThreadDetail;
  started: boolean;
  onPick: (text: string) => void;
  onRunAgain: (asked: { text: string; attachments: Attachment[] }) => void;
}) {
  const router = useRouter();
  const [daily, setDaily] = useState(false);
  const [time, setTime] = useState(DEFAULT_DAILY_TIME);
  const everyDay = useMutation({
    mutationFn: async () => {
      const response = await fetch(`/api/v1/threads/${detail.thread.id}/every-day`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ time }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error?.message ?? "Couldn't set it up. Try again.");
      return body as { threadId: string; title: string };
    },
    onSuccess: (routine) => {
      setDaily(false);
      toast.success(`Every day at ${time}`, {
        description: 'It posts each run in its own channel.',
        action: {
          label: 'Open',
          onClick: () => router.push(`/t/${routine.threadId}` as Route),
        },
      });
    },
    onError: (error) => toast.error(error.message),
  });

  let chips: Array<{ key: string; icon: typeof Search; label: string; onClick: () => void }> = [];
  if (detail.thread.kind === 'agent' && !started) {
    chips = STARTERS.map((s) => ({
      key: s.label,
      icon: s.icon,
      label: s.label,
      onClick: () => onPick(s.text),
    }));
  } else if (detail.thread.kind === 'job') {
    const last = detail.runs.at(-1)?.run;
    if (last && (last.status === 'succeeded' || last.status === 'partly_done')) {
      chips = [
        {
          key: 'again',
          icon: RotateCcw,
          label: 'Run again',
          onClick: () => onRunAgain(ownerMessage(last.request)),
        },
        ...(REPEATABLE_SOURCES.has(last.source)
          ? [
              {
                key: 'daily',
                icon: Repeat,
                label: 'Do this every day',
                onClick: () => setDaily(true),
              },
            ]
          : []),
      ];
    }
  }
  if (chips.length === 0) return null;
  if (daily) {
    return (
      <div className="mb-2 flex items-center gap-2 rounded-full bg-panel py-1.5 pr-1.5 pl-4 text-[14px] shadow-bubble">
        <Repeat className="size-4 shrink-0 text-[var(--accent-color)]" />
        <span className="shrink-0">Every day at</span>
        <input
          type="time"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          className="h-8 rounded-lg bg-foreground/[0.06] px-2 text-[14px] outline-none"
          aria-label="Time each day"
        />
        <span className="min-w-0 flex-1" />
        <button
          type="button"
          onClick={() => everyDay.mutate()}
          disabled={everyDay.isPending || !time}
          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-color)] px-3.5 py-1.5 text-[13.5px] font-semibold text-white disabled:opacity-60"
        >
          {everyDay.isPending && <Loader2 className="size-3.5 animate-spin" />}
          Set up
        </button>
        <button
          type="button"
          onClick={() => setDaily(false)}
          className="flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/[0.06]"
          aria-label="Not now"
        >
          <X className="size-4" />
        </button>
      </div>
    );
  }
  return (
    <div className="scrollbar-none mb-2 flex gap-2 overflow-x-auto">
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          onClick={chip.onClick}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-panel px-3.5 py-2 text-[13.5px] font-medium shadow-bubble transition-transform hover:scale-[1.02] active:scale-[0.98]"
        >
          <chip.icon className="size-4 text-[var(--accent-color)]" />
          {chip.label}
        </button>
      ))}
    </div>
  );
}
