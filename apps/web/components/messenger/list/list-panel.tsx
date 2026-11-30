'use client';

import type { ThreadListItem } from '@hikiuke/api-client/types';
import { THREAD_FOLDER_LABEL, THREAD_FOLDERS, type ThreadFolder } from '@hikiuke/core/threads';
import { cn } from 'cn';
import { Archive, ArrowLeft, ListChecks, PenLine, Repeat, Search, X } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useDeferredValue, useMemo, useState } from 'react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { useThreadArrivals } from '@/hooks/use-thread-arrivals';
import { useArchivedThreads, useThreads } from '@/hooks/use-threads';
import { useSettingsStack } from '../settings/settings-context';
import { SettingsStack } from '../settings/settings-stack';
import { TrialPill } from '../trial/trial-pill';
import { MainMenu } from './main-menu';
import { SelectionBar } from './selection-bar';
import { StopButton } from './stop-button';
import { ThreadRow } from './thread-row';

const DONE_STATUSES = new Set(['succeeded', 'partly_done']);
const SKELETON_ROWS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

function inFolder(thread: ThreadListItem, folder: ThreadFolder): boolean {
  switch (folder) {
    case 'all':
      return true;
    case 'needs_you':
      return thread.waiting > 0;
    case 'working':
      return thread.active > 0;
    case 'routines':
      return thread.kind === 'routine' || thread.routineId !== null;
    case 'done':
      return (
        thread.kind !== 'agent' &&
        thread.waiting === 0 &&
        thread.active === 0 &&
        DONE_STATUSES.has(thread.latestRun?.status ?? '')
      );
  }
}

const EMPTY_FOLDER: Record<ThreadFolder, string> = {
  all: 'Nothing here yet. Hand your agent a job and it opens a thread for it.',
  needs_you: 'Nothing needs you. Decisions show up here with an amber count.',
  working: 'Nothing is working right now. Jobs show up here while they run.',
  routines: 'No routines yet. Turn one on in Settings › Routines and its work lands here.',
  done: 'Finished jobs land here.',
};

function matches(thread: ThreadListItem, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return `${thread.title} ${thread.preview.text}`.toLowerCase().includes(q);
}

function activeThreadId(pathname: string, threads: ThreadListItem[]): string | null {
  if (pathname === '/home') return threads.find((t) => t.kind === 'agent')?.id ?? null;
  const match = /^\/t\/([^/]+)/.exec(pathname);
  return match?.[1] ?? null;
}

/** The left column (messenger.md §4): menu, search, Stop, folders, threads, compose. */
export function ListPanel({ className }: { className?: string }) {
  const { data, isPending } = useThreads();
  const arrivals = useThreadArrivals(data?.threads);
  const settings = useSettingsStack();
  const pathname = usePathname();
  const router = useRouter();
  const [folder, setFolder] = useState<ThreadFolder>('all');
  const [query, setQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const archived = useArchivedThreads(showArchived);
  const [selection, setSelection] = useState<Set<string> | null>(null);
  const toggleSelect = (threadId: string) =>
    setSelection((current) => {
      const next = new Set(current ?? []);
      if (next.has(threadId)) next.delete(threadId);
      else next.add(threadId);
      return next;
    });
  const deferredQuery = useDeferredValue(query);

  const threads = data?.threads ?? [];
  const counts = useMemo(() => {
    const result = {} as Record<ThreadFolder, number>;
    for (const f of THREAD_FOLDERS) {
      result[f] =
        f === 'needs_you'
          ? threads.reduce((n, t) => n + t.waiting, 0)
          : f === 'working'
            ? threads.filter((t) => t.active > 0).length
            : 0;
    }
    return result;
  }, [threads]);

  const source = showArchived ? (archived.data?.threads ?? []) : threads;
  const visible = source.filter(
    (t) => (showArchived || inFolder(t, folder)) && matches(t, deferredQuery),
  );
  const active = activeThreadId(pathname, threads);

  return (
    <aside
      data-tour="list"
      className={cn(
        'relative flex h-full flex-col overflow-hidden rounded-[28px] bg-panel shadow-float',
        className,
      )}
    >
      <div className="flex items-center gap-2 px-3 pt-3 pb-2">
        {showArchived ? (
          <button
            type="button"
            onClick={() => setShowArchived(false)}
            className="flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
            aria-label="Back to all threads"
          >
            <ArrowLeft className="size-5" />
          </button>
        ) : (
          <MainMenu />
        )}
        <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-full bg-foreground/[0.06] px-3.5 focus-within:ring-2 focus-within:ring-[var(--accent-color)]/50">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={showArchived ? 'Search archived' : 'Search'}
            className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} aria-label="Clear search">
              <X className="size-4 text-muted-foreground" />
            </button>
          )}
        </label>
        <StopButton />
      </div>
      {!showArchived && <TrialPill />}

      {!showArchived && (
        <nav
          className="scrollbar-none flex shrink-0 gap-1 overflow-x-auto border-b border-border px-3"
          aria-label="Folders"
        >
          {THREAD_FOLDERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFolder(f)}
              className={cn(
                'relative flex shrink-0 items-center gap-1.5 px-2.5 pt-1.5 pb-2.5 text-[14px] font-medium transition-colors',
                folder === f
                  ? 'text-[var(--accent-color)]'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {THREAD_FOLDER_LABEL[f]}
              {counts[f] > 0 && (
                <span
                  className={cn(
                    'flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1 text-[11px] font-semibold text-white',
                    f === 'needs_you' ? 'bg-needs-you' : 'bg-running',
                  )}
                >
                  {counts[f]}
                </span>
              )}
              {folder === f && (
                <span className="absolute inset-x-1.5 bottom-0 h-[3px] rounded-t-full bg-[var(--accent-color)]" />
              )}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setSelection((s) => (s ? null : new Set()))}
            className={cn(
              'ml-auto flex shrink-0 items-center gap-1 px-2 pt-1.5 pb-2.5 text-[13px] font-medium',
              selection
                ? 'text-[var(--accent-color)]'
                : 'text-muted-foreground hover:text-foreground',
            )}
            aria-pressed={selection !== null}
          >
            <ListChecks className="size-4" />
            {selection ? 'Done' : 'Select'}
          </button>
        </nav>
      )}

      <div className="scrollbar-thin flex-1 overflow-y-auto px-1.5 py-1.5">
        {isPending && !showArchived ? (
          <div className="space-y-1 p-1">
            {SKELETON_ROWS.map((key) => (
              <div key={key} className="flex items-center gap-3 px-1.5 py-2">
                <Skeleton className="size-12 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-2/3" />
                  <Skeleton className="h-3 w-5/6" />
                </div>
              </div>
            ))}
          </div>
        ) : visible.length === 0 ? (
          <p className="px-6 py-10 text-center text-[14px] leading-relaxed text-muted-foreground">
            {deferredQuery
              ? `Nothing matches “${deferredQuery}”.`
              : showArchived
                ? 'Nothing archived. Archive a thread from its menu to tuck it away here.'
                : EMPTY_FOLDER[folder]}
          </p>
        ) : (
          <ul className="space-y-0.5">
            {visible.map((thread) => (
              <li key={thread.id}>
                <ThreadRow
                  thread={thread}
                  active={thread.id === active}
                  selecting={selection !== null}
                  selected={selection?.has(thread.id) ?? false}
                  onSelect={toggleSelect}
                  arrived={arrivals.has(thread.id)}
                />
              </li>
            ))}
          </ul>
        )}
        {!showArchived && folder === 'all' && !deferredQuery && (
          <button
            type="button"
            onClick={() => setShowArchived(true)}
            className="mt-2 mb-16 flex w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-[14px] text-muted-foreground hover:bg-foreground/[0.05]"
          >
            <Archive className="size-4" />
            Archived threads
          </button>
        )}
      </div>

      {selection && (
        <SelectionBar selected={selection} threads={source} onDone={() => setSelection(null)} />
      )}

      {!showArchived && !selection && (
        <DropdownMenu>
          <DropdownMenuTrigger
            className="absolute right-4 bottom-4 flex size-14 items-center justify-center rounded-full bg-[var(--accent-color)] text-white shadow-float transition-transform hover:scale-105 active:scale-95"
            aria-label="Start something new"
          >
            <PenLine className="size-6" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            side="top"
            className="glass w-60 rounded-2xl p-1.5 shadow-float"
          >
            <DropdownMenuItem
              className="rounded-xl py-2.5"
              onSelect={() => router.push('/home?compose=1')}
            >
              <PenLine />
              New job
            </DropdownMenuItem>
            <DropdownMenuItem
              className="rounded-xl py-2.5"
              onSelect={() => settings.openSettings('routines')}
            >
              <Repeat />
              New routine
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      <div
        className={cn(
          'absolute inset-0 z-10 bg-panel transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]',
          settings.open ? 'translate-x-0' : 'pointer-events-none translate-x-full',
        )}
        aria-hidden={!settings.open}
      >
        {settings.open && <SettingsStack />}
      </div>
    </aside>
  );
}
