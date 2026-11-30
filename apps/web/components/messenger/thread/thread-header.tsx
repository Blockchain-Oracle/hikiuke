'use client';

import type { ThreadDetail } from '@hikiuke/api-client/types';
import { isActiveRun } from '@hikiuke/core/runs';
import { useMutation } from '@tanstack/react-query';
import { cn } from 'cn';
import {
  Archive,
  ArrowLeft,
  Bell,
  BellOff,
  EllipsisVertical,
  PanelRight,
  Phone,
  Pin,
  PinOff,
  Square,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useDeleteThread, useThreads, useUpdateThread } from '@/hooks/use-threads';
import { duration, formatCost } from '@/lib/format';
import { api } from '@/lib/web-api';
import { ConfirmDelete } from '../confirm-delete';
import { WorkingDots } from '../list/thread-row';
import { ThreadAvatar } from '../thread-avatar';
import { useVoice } from '../voice/voice-call';

function statusFor(
  detail: ThreadDetail,
  working: number,
): { text: string; tone: string; dots?: boolean } {
  if (detail.thread.kind === 'agent') {
    return working > 0
      ? { text: `your agent · ${working} working`, tone: 'text-[var(--accent-color)]', dots: true }
      : { text: 'your agent', tone: 'text-muted-foreground' };
  }
  const last = detail.runs.at(-1);
  if (!last) return { text: 'nothing has run yet', tone: 'text-muted-foreground' };
  const run = last.run;
  const waiting =
    last.approvals.some((a) => a.status === 'pending') ||
    last.questions.some((q) => q.status === 'open');
  if (waiting) return { text: 'waiting for you', tone: 'text-needs-you' };
  if (isActiveRun(run.status) || run.status === 'stopping') {
    return {
      text: `working · step ${Math.max(1, run.stepCount)}`,
      tone: 'text-[var(--accent-color)]',
      dots: true,
    };
  }
  const spent = detail.runs.reduce((sum, r) => sum + r.run.costMicros, 0);
  const took = run.startedAt ? ` · ${duration(run.startedAt, run.endedAt)}` : '';
  if (run.status === 'succeeded' || run.status === 'partly_done') {
    return { text: `done${took} · ${formatCost(spent)}`, tone: 'text-muted-foreground' };
  }
  if (run.status === 'stopped') return { text: 'stopped by you', tone: 'text-muted-foreground' };
  if (run.status === 'failed') return { text: "couldn't finish", tone: 'text-failed' };
  return { text: run.status, tone: 'text-muted-foreground' };
}

/** The floating header (messenger.md §5): who, what state, Stop, the side panel, and the menu. */
export function ThreadHeader({
  detail,
  panelOpen,
  onTogglePanel,
}: {
  detail: ThreadDetail;
  panelOpen: boolean;
  onTogglePanel: () => void;
}) {
  const threads = useThreads().data?.threads ?? [];
  const update = useUpdateThread();
  const remove = useDeleteThread();
  const [confirming, setConfirming] = useState(false);
  const voice = useVoice();
  const t = detail.thread;
  const working = threads.reduce((n, row) => n + (row.kind === 'agent' ? 0 : row.active), 0);
  const status = statusFor(detail, working);
  const activeRun = detail.runs.find((r) => isActiveRun(r.run.status));
  const stop = useMutation({
    mutationFn: (runId: string) => api.stopRun(runId),
    onSuccess: () =>
      toast.success('Stopped', { description: 'Nothing from this job is waiting to run.' }),
    onError: (error) => toast.error("Couldn't stop it", { description: error.message }),
  });

  return (
    <div className="pointer-events-auto flex items-center gap-2">
      <Link
        href="/chats"
        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-panel text-muted-foreground shadow-float md:hidden"
        aria-label="Back to threads"
      >
        <ArrowLeft className="size-5" />
      </Link>
      <button
        type="button"
        onClick={onTogglePanel}
        className="flex min-w-0 items-center gap-2.5 rounded-full bg-panel py-1.5 pr-5 pl-1.5 text-left shadow-float transition-colors hover:bg-panel/95"
      >
        <ThreadAvatar avatar={t.avatar} channel={t.kind === 'routine'} size="sm" />
        <div className="min-w-0">
          <p className="truncate text-[15px] leading-5 font-semibold">{t.title}</p>
          <p
            className={cn(
              'flex items-center gap-1.5 truncate text-[12.5px] leading-4',
              status.tone,
            )}
          >
            {status.text}
            {status.dots && <WorkingDots />}
          </p>
        </div>
      </button>
      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        {activeRun && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => stop.mutate(activeRun.run.id)}
                disabled={stop.isPending}
                className="flex h-11 items-center gap-1.5 rounded-full bg-panel px-4 text-[14px] font-semibold text-failed shadow-float hover:bg-failed/10"
              >
                <Square className="size-3.5 fill-current" />
                Stop
              </button>
            </TooltipTrigger>
            <TooltipContent>Stop this job now. Nothing waiting will run.</TooltipContent>
          </Tooltip>
        )}
        {voice.supported && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={voice.startCall}
                className={cn(
                  'flex size-11 items-center justify-center rounded-full shadow-float',
                  voice.inCall
                    ? 'bg-[var(--accent-color)] text-white'
                    : 'bg-panel text-muted-foreground hover:text-[var(--accent-color)]',
                )}
                aria-label={voice.inCall ? 'Show the call' : 'Call Hikiuke'}
              >
                <Phone className="size-5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>
              {voice.inCall
                ? "You're on a call with Hikiuke"
                : 'Talk to Hikiuke: hand over jobs by voice'}
            </TooltipContent>
          </Tooltip>
        )}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onTogglePanel}
              className={cn(
                'flex size-11 items-center justify-center rounded-full shadow-float transition-colors',
                panelOpen
                  ? 'bg-[var(--accent-color)] text-white'
                  : 'bg-panel text-muted-foreground hover:text-foreground',
              )}
              aria-label={panelOpen ? 'Hide the side panel' : 'Show the side panel'}
            >
              <PanelRight className="size-5" />
            </button>
          </TooltipTrigger>
          <TooltipContent>
            {t.kind === 'agent' ? 'Your day' : 'Details, recording and steps'}
          </TooltipContent>
        </Tooltip>
        {t.kind !== 'agent' && (
          <DropdownMenu>
            <DropdownMenuTrigger
              className="flex size-11 items-center justify-center rounded-full bg-panel text-muted-foreground shadow-float hover:text-foreground"
              aria-label="Thread menu"
            >
              <EllipsisVertical className="size-5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="glass w-52 rounded-2xl p-1.5 shadow-float">
              <DropdownMenuItem
                className="rounded-xl"
                onSelect={() => update.mutate({ threadId: t.id, change: { pinned: !t.pinned } })}
              >
                {t.pinned ? <PinOff /> : <Pin />}
                {t.pinned ? 'Unpin' : 'Pin to top'}
              </DropdownMenuItem>
              <DropdownMenuItem
                className="rounded-xl"
                onSelect={() => update.mutate({ threadId: t.id, change: { muted: !t.muted } })}
              >
                {t.muted ? <Bell /> : <BellOff />}
                {t.muted ? 'Unmute' : 'Mute alerts'}
              </DropdownMenuItem>
              <DropdownMenuItem
                className="rounded-xl"
                onSelect={() => update.mutate({ threadId: t.id, change: { archived: true } })}
              >
                <Archive />
                Archive
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                className="rounded-xl"
                disabled={Boolean(activeRun)}
                onSelect={() => setConfirming(true)}
              >
                <Trash2 />
                {activeRun ? 'Stop it before deleting' : 'Delete thread'}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <ConfirmDelete
        open={confirming}
        onOpenChange={setConfirming}
        title={`Delete “${t.title}”?`}
        onConfirm={() => remove.mutate(t.id)}
      />
    </div>
  );
}
