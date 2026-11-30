'use client';

import type { ThreadListItem } from '@hikiuke/api-client/types';
import { cn } from 'cn';
import { ArrowUpRight, BellDot, Check, CircleX, Globe, LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useThreads } from '@/hooks/use-threads';
import type { CallJob } from './call-types';

/** Where a job opened on the call stands, from the live thread list. */
export type JobState = 'starting' | 'working' | 'waiting' | 'done' | 'failed';

export interface JobProgress {
  readonly state: JobState;
  /** Its latest step while working, its result once done, in plain words. */
  readonly line: string;
  readonly runId: string | null;
}

const FAILED_STATUSES = new Set(['failed', 'stopped', 'partly_done']);
/** How soon to ask again for a job's browser that hasn't opened yet. */
const PEEK_RETRY_MS = 3_000;

export function progressOf(thread: ThreadListItem | undefined): JobProgress {
  if (!thread) return { state: 'starting', line: 'Starting', runId: null };
  const runId = thread.latestRun?.id ?? null;
  if (thread.waiting > 0) return { state: 'waiting', line: thread.preview.text, runId };
  if (thread.active > 0) return { state: 'working', line: thread.preview.text, runId };
  const status = thread.latestRun?.status;
  if (status && FAILED_STATUSES.has(status))
    return { state: 'failed', line: thread.preview.text, runId };
  if (status === 'succeeded') return { state: 'done', line: thread.preview.text, runId };
  return { state: 'starting', line: thread.preview.text, runId };
}

/** Live progress for the jobs a call opened, kept fresh by the app's live events. */
export function useJobProgress(jobs: readonly CallJob[]): Map<string, JobProgress> {
  const threads = useThreads();
  const byId = new Map((threads.data?.threads ?? []).map((t) => [t.id, t]));
  const progress = new Map<string, JobProgress>();
  for (const job of jobs) {
    if (job.threadId) progress.set(job.threadId, progressOf(byId.get(job.threadId)));
  }
  return progress;
}

const STATE_LABEL: Record<JobState, string> = {
  starting: 'Starting',
  working: 'Working',
  waiting: 'Needs you',
  done: 'Done',
  failed: "Didn't finish",
};

/** One job the call opened: what it's doing right now, and a link to its thread. */
export function CallJobRow({ job, progress }: { job: CallJob; progress: JobProgress | undefined }) {
  const state = progress?.state ?? 'starting';
  const Icon =
    state === 'done'
      ? Check
      : state === 'failed'
        ? CircleX
        : state === 'waiting'
          ? BellDot
          : LoaderCircle;
  const body = (
    <>
      <Icon
        className={cn(
          'size-4 shrink-0',
          state === 'done' && 'text-done',
          state === 'failed' && 'text-failed',
          state === 'waiting' && 'text-amber-600 dark:text-amber-400',
          (state === 'working' || state === 'starting') &&
            'animate-spin text-[var(--accent-color)]',
        )}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-medium">{job.title}</span>
        <span className="block truncate text-[12.5px] text-muted-foreground">
          {STATE_LABEL[state]}
          {progress?.line && progress.line !== STATE_LABEL[state] ? ` · ${progress.line}` : ''}
        </span>
      </span>
      {job.threadId && <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" />}
    </>
  );
  return job.threadId ? (
    <Link
      href={`/t/${job.threadId}`}
      className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 hover:bg-foreground/[0.06]"
    >
      {body}
    </Link>
  ) : (
    <div className="flex items-center gap-2.5 rounded-xl px-2 py-1.5">{body}</div>
  );
}

interface Frame {
  jpeg: string;
  url: string;
}

function hostOf(url: string) {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/**
 * A small, read-only look at a job's hosted browser while you talk (watch it while you talk).
 * Nothing shows until the job actually opens a browser; it goes away when the browser closes.
 */
export function JobBrowserPeek({ runId }: { runId: string }) {
  const [frame, setFrame] = useState<Frame | null>(null);
  useEffect(() => {
    setFrame(null);
    let source: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;
    // The job may not have opened its browser yet: the relay says "closed" (or refuses) until it
    // does, and an EventSource never retries either on its own, so keep asking until frames come.
    const connect = () => {
      if (stopped) return;
      source = new EventSource(`/api/v1/runs/${runId}/live`);
      source.addEventListener('frame', (event) => {
        setFrame(JSON.parse((event as MessageEvent<string>).data) as Frame);
      });
      const again = () => {
        source?.close();
        retry = setTimeout(connect, PEEK_RETRY_MS);
      };
      // "closed" here means no browser is open for the job yet (or any more); this view only
      // lives while the job is working, so look again shortly.
      source.addEventListener('closed', () => {
        setFrame(null);
        again();
      });
      source.onerror = () => {
        if (source?.readyState === EventSource.CLOSED) again();
      };
    };
    connect();
    return () => {
      stopped = true;
      if (retry) clearTimeout(retry);
      source?.close();
    };
  }, [runId]);
  // Waiting for the first frame: nothing to show yet (the job may never open a browser).
  if (!frame) return <span data-peek-waiting={runId} hidden />;
  return (
    <div className="mx-3.5 mb-1 overflow-hidden rounded-xl border border-border/60 bg-black/5">
      {/* biome-ignore lint/performance/noImgElement: a live JPEG frame from our own relay */}
      <img
        src={`data:image/jpeg;base64,${frame.jpeg}`}
        alt="The job's browser, live"
        className="aspect-[16/10] w-full object-cover object-top"
      />
      <p className="flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] text-muted-foreground">
        <Globe className="size-3.5" />
        <span className="truncate">{hostOf(frame.url)}</span>
      </p>
    </div>
  );
}
