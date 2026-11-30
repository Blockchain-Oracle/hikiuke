'use client';

import type { ThreadDetail } from '@hikiuke/api-client/types';
import { type Attachment, ownerMessage } from '@hikiuke/core/attachments';
import { BookOpen, Globe, Plane, RotateCcw, Search } from 'lucide-react';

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
      ];
    }
  }
  if (chips.length === 0) return null;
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
