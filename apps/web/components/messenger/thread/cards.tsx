'use client';

import type { AgentNoteView, ResultView, ThreadListItem } from '@hikiuke/api-client/types';
import type { Attachment } from '@hikiuke/core/attachments';
import { cn } from 'cn';
import { ArrowUpRight, ChevronRight, Film } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { LiveBrowser } from '@/components/runs/live-browser';
import { RecordingPlayer } from '@/components/runs/recording-player';
import type { ReplayFrame } from '@/components/runs/replay-strip';
import { useThreads } from '@/hooks/use-threads';
import { WorkingDots } from '../list/thread-row';
import { ThreadAvatar } from '../thread-avatar';
import { AgentBubble, CardBubble, OwnerBubble } from './bubbles';

const RESULT_LOGO: Record<string, string> = {
  gmail: '/logos/gmail.svg',
  googlecalendar: '/logos/googlecalendar.svg',
  googledrive: '/logos/googledrive.svg',
  github: '/logos/github-light.svg',
  slack: '/logos/slack.svg',
};

/** Where a finished job's work landed, with a link to it at the destination. */
export function ResultCard({ result }: { result: ResultView }) {
  const logo = result.provider ? RESULT_LOGO[result.provider] : undefined;
  const body = (
    <div className="flex items-center gap-3 px-3.5 py-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white ring-1 ring-black/5 dark:bg-[#2b2b30]">
        {logo ? (
          <Image src={logo} alt="" width={22} height={22} />
        ) : (
          <ArrowUpRight className="size-5 text-[var(--accent-color)]" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[12px] font-medium tracking-wide text-muted-foreground uppercase">
          {result.kind.replaceAll('_', ' ')}
        </p>
        <p className="truncate text-[15px] font-semibold">{result.title}</p>
      </div>
      {result.url && <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" />}
    </div>
  );
  return (
    <CardBubble>
      {result.url ? (
        <a
          href={result.url}
          target="_blank"
          rel="noreferrer"
          className="block hover:bg-foreground/[0.03]"
        >
          {body}
        </a>
      ) : (
        body
      )}
    </CardBubble>
  );
}

/** The hosted browser, live, inside the chat. */
export function LiveCard({ runId }: { runId: string }) {
  return (
    <CardBubble className="p-2">
      <LiveBrowser runId={runId} />
    </CardBubble>
  );
}

/** Every browser job leaves a recording: one picture per step, scrubbable. */
export function RecordingCard({ runId, frames }: { runId: string; frames: ReplayFrame[] }) {
  return (
    <CardBubble>
      <div className="flex items-center gap-2 px-3.5 pt-3 text-[13px] font-semibold">
        <Film className="size-4 text-[var(--accent-color)]" />
        Recording · {frames.length} {frames.length === 1 ? 'step' : 'steps'}
      </div>
      <div className="p-2">
        <RecordingPlayer runId={runId} frames={frames} compact />
      </div>
    </CardBubble>
  );
}

function statusLine(thread: ThreadListItem | undefined): {
  text: string;
  tone: string;
  working: boolean;
} {
  if (!thread) return { text: 'Opening…', tone: 'text-muted-foreground', working: true };
  if (thread.waiting > 0) return { text: 'Needs you', tone: 'text-needs-you', working: false };
  if (thread.active > 0)
    return { text: thread.preview.text, tone: 'text-muted-foreground', working: true };
  const status = thread.latestRun?.status;
  if (status === 'succeeded' || status === 'partly_done') {
    return { text: thread.preview.text, tone: 'text-muted-foreground', working: false };
  }
  if (status === 'failed') return { text: "Couldn't finish", tone: 'text-failed', working: false };
  if (status === 'stopped')
    return { text: 'Stopped', tone: 'text-muted-foreground', working: false };
  return { text: thread.preview.text, tone: 'text-muted-foreground', working: false };
}

/**
 * A job you handed over in the agent thread: your words, the agent saying where it went, and a
 * live card of that thread (messenger.md §5, rule 1: say where the result will appear).
 */
/** The files on a handed-over job, as the messages route stored them on the note. */
function noteAttachments(note: AgentNoteView): Attachment[] {
  const list = note.data.attachments;
  return Array.isArray(list) ? (list as Attachment[]) : [];
}

export function HandoffItems({ note }: { note: AgentNoteView }) {
  const { data } = useThreads();
  const thread = data?.threads.find((t) => t.id === note.threadId);
  const status = statusLine(thread);
  return (
    <>
      <OwnerBubble
        text={note.body}
        at={note.createdAt}
        delivered
        attachments={noteAttachments(note)}
      />
      <AgentBubble
        text="On it. I opened a thread for this and I'll post everything there, so you can walk away."
        at={note.createdAt}
      >
        {note.threadId && (
          <Link
            href={`/t/${note.threadId}`}
            className="mt-2 flex items-center gap-3 rounded-2xl bg-foreground/[0.05] p-2.5 transition-colors hover:bg-foreground/[0.09]"
          >
            <ThreadAvatar avatar={thread?.avatar ?? 'job'} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-semibold">{thread?.title ?? note.body}</p>
              <p className={cn('flex items-center gap-1.5 truncate text-[13px]', status.tone)}>
                {status.working && <WorkingDots className="text-[var(--accent-color)]" />}
                <span className="truncate">{status.text}</span>
              </p>
            </div>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
          </Link>
        )}
      </AgentBubble>
    </>
  );
}
