'use client';

import type { ThreadDetail } from '@hikiuke/api-client/types';
import { type Attachment, ownerMessage } from '@hikiuke/core/attachments';
import { cn } from 'cn';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { NoticeCard } from '@/components/receipts/notice-card';
import { QuestionCard } from '@/components/receipts/question-card';
import { Receipt } from '@/components/receipts/receipt';
import { useUser } from '@/components/shell/user-context';
import { Skeleton } from '@/components/ui/skeleton';
import { useSendMessage, useThread, useThreads, useUpdateThread } from '@/hooks/use-threads';
import { playSound } from '@/lib/sounds';
import { RightPanel } from '../right/right-panel';
import {
  AgentBubble,
  CardBubble,
  DayChip,
  OwnerBubble,
  SystemChip,
  TriggerChip,
  WorkingBubble,
} from './bubbles';
import { buildItems, type ChatItem } from './build-items';
import { CallCard } from './call-card';
import { HandoffItems, LiveCard, RecordingCard, ResultCard } from './cards';
import { Composer } from './composer';
import { NoteBubble } from './note-bubble';
import { StepsFold } from './steps-fold';
import { Suggestions } from './suggestions';
import { ThreadHeader } from './thread-header';

const NEAR_BOTTOM_PX = 160;
const PANEL_PREF_KEY = 'hikiuke.panel';
const WIDE_SCREEN_PX = 1280;

function ChatRow({
  item,
  threadId,
  onRetry,
  retrying,
}: {
  item: ChatItem;
  threadId: string;
  onRetry: (asked: { text: string; attachments: Attachment[] }) => void;
  retrying: boolean;
}) {
  switch (item.type) {
    case 'day':
      return <DayChip at={item.at} />;
    case 'trigger':
      return <TriggerChip text={item.text} at={item.at} />;
    case 'owner':
      return (
        <OwnerBubble
          text={item.text}
          at={item.at}
          delivered={item.delivered}
          attachments={item.attachments}
        />
      );
    case 'agent':
      return <AgentBubble text={item.text} at={item.at} />;
    case 'steps':
      return <StepsFold events={item.events} summary={item.run.run.summary} />;
    case 'approval':
      return (
        <CardBubble>
          <Receipt approval={item.approval} />
        </CardBubble>
      );
    case 'question':
      return (
        <CardBubble>
          <QuestionCard question={item.question} />
        </CardBubble>
      );
    case 'notice':
      return (
        <CardBubble>
          <NoticeCard notice={item.notice} />
        </CardBubble>
      );
    case 'live':
      return <LiveCard runId={item.run.run.id} />;
    case 'recording':
      return <RecordingCard runId={item.run.run.id} frames={item.frames} />;
    case 'result':
      return <ResultCard result={item.result} />;
    case 'system':
      return (
        <SystemChip
          text={item.text}
          tone={item.tone}
          retrying={retrying}
          onRetry={
            item.retry ? () => onRetry(ownerMessage(item.retry?.run.request ?? '')) : undefined
          }
        />
      );
    case 'working':
      return <WorkingBubble text={item.text} />;
    case 'handoff':
      return <HandoffItems note={item.note} />;
    case 'note':
      return <NoteBubble note={item.note} />;
    case 'call':
      return <CallCard call={item.call} threadId={threadId} />;
  }
}

function Welcome() {
  const user = useUser();
  return (
    <AgentBubble
      at={new Date().toISOString()}
      text={`Hi ${user.name.split(' ')[0]}. I'm your agent. Hand me a job below and I'll open a thread for it, work on it while you're away, and ask you before anything that matters. Whatever needs you waits on the right.`}
    />
  );
}

function ChatSkeleton() {
  return (
    <div className="space-y-4 px-4 pt-24">
      <Skeleton className="ml-auto h-10 w-2/5 rounded-[20px]" />
      <Skeleton className="h-8 w-48 rounded-full" />
      <Skeleton className="h-20 w-3/5 rounded-[20px]" />
      <Skeleton className="h-36 w-3/5 rounded-[20px]" />
    </div>
  );
}

function useHighlight(items: ChatItem[]) {
  const params = useSearchParams();
  const item = params.get('item');
  const done = useRef<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: retries once new items have rendered
  useEffect(() => {
    if (!item || done.current === item) return;
    const el = document.getElementById(item);
    if (!el) return;
    done.current = item;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('ring-4', 'ring-needs-you/60');
    setTimeout(() => el.classList.remove('ring-4', 'ring-needs-you/60'), 2400);
  }, [item, items]);
}

/** One thread: the chat in the middle, the side panel on the right (messenger.md §5–§7). */
export function ThreadScreen({ threadId }: { threadId: string }) {
  const { data, isPending, isError } = useThread(threadId);
  const threads = useThreads().data?.threads;
  const update = useUpdateThread();
  const send = useSendMessage(threadId);
  const scroller = useRef<HTMLDivElement>(null);
  const [prefill, setPrefill] = useState<{ text: string; nonce: number } | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const params = useSearchParams();

  const { timeZone } = useUser();
  const items = useMemo(() => (data ? buildItems(data, timeZone) : []), [data, timeZone]);
  useHighlight(items);

  // The side panel opens by default on wide screens, and remembers the owner's choice.
  useEffect(() => {
    const saved = localStorage.getItem(PANEL_PREF_KEY);
    setPanelOpen(saved ? saved === 'open' : window.innerWidth >= WIDE_SCREEN_PX);
  }, []);
  const togglePanel = () =>
    setPanelOpen((open) => {
      localStorage.setItem(PANEL_PREF_KEY, open ? 'closed' : 'open');
      return !open;
    });

  // Opening a thread marks it read.
  const listRow = threads?.find((t) => t.id === threadId);
  // biome-ignore lint/correctness/useExhaustiveDependencies: new activity in an open thread is read too
  useEffect(() => {
    if (listRow?.unread) update.mutate({ threadId, change: { read: true } });
  }, [listRow?.unread, listRow?.lastActivityAt, threadId, update.mutate]);

  // Follow the conversation when you're at the bottom; leave you alone when you've scrolled up.
  const previousCount = useRef(0);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
    if (previousCount.current === 0 || nearBottom) el.scrollTop = el.scrollHeight;
    if (previousCount.current > 0 && items.length > previousCount.current) {
      const last = items.at(-1);
      if (last?.type === 'approval' || last?.type === 'question') playSound('needs_you');
      else if (last?.type === 'agent') playSound('answer');
    }
    previousCount.current = items.length;
  }, [items]);

  const agent = data?.thread.kind === 'agent';
  const hasStarted = agent ? (data?.notes.length ?? 0) > 0 : (data?.runs.length ?? 0) > 0;

  return (
    <div className="flex h-full min-w-0 flex-1 gap-3">
      <section className="relative flex h-full min-w-0 flex-1 flex-col">
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 px-3 pt-3 md:px-4">
          {data && <ThreadHeader detail={data} panelOpen={panelOpen} onTogglePanel={togglePanel} />}
        </div>
        <div
          ref={scroller}
          className="scrollbar-thin flex-1 overflow-y-auto px-3 pt-20 pb-4 md:px-6"
        >
          <div className="mx-auto flex max-w-[780px] flex-col gap-2">
            {isPending && <ChatSkeleton />}
            {isError && (
              <p className="mt-24 rounded-2xl bg-panel p-6 text-center text-[15px] shadow-float">
                This thread doesn't exist, or it belongs to another account.
              </p>
            )}
            {data && agent && !hasStarted && <Welcome />}
            {items.map((item) => (
              <div key={item.key} id={item.key} className="rounded-[22px] transition-shadow">
                <ChatRow
                  item={item}
                  threadId={threadId}
                  retrying={send.isPending}
                  onRetry={({ text, attachments }) =>
                    send.mutate({ text: `Try again: ${text}`, attachments })
                  }
                />
              </div>
            ))}
          </div>
        </div>
        <div
          className="mx-auto w-full max-w-[820px] px-3 pb-3 md:px-6 md:pb-4"
          data-tour="composer"
        >
          {data && (
            <Suggestions
              detail={data}
              started={hasStarted}
              onPick={(text) => setPrefill({ text, nonce: Date.now() })}
              onRunAgain={({ text, attachments }) =>
                send.mutate({ text: `Run this again: ${text}`, attachments })
              }
            />
          )}
          <Composer
            placeholder={agent ? 'Hand Hikiuke a job…' : 'Reply to this job…'}
            sending={send.isPending}
            autoFocus={params.get('compose') === '1'}
            prefill={prefill}
            onSend={(text, attachments) => send.mutateAsync({ text, attachments })}
          />
        </div>
      </section>
      {data && (
        <RightPanel
          detail={data}
          open={panelOpen}
          onClose={togglePanel}
          className={cn(!panelOpen && 'hidden')}
        />
      )}
    </div>
  );
}

export type { ThreadDetail };
