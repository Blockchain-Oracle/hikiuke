'use client';

import type { ThreadDetail } from '@hikiuke/api-client/types';
import { cn } from 'cn';
import { Maximize2, Minimize2, X } from 'lucide-react';
import { useState } from 'react';
import { ThreadAvatar } from '../thread-avatar';
import { Stage } from './stage';
import { TodayRail } from './today-rail';

/**
 * The right-hand panel (messenger.md §6–§7): your day beside the agent thread, the job's stage
 * beside a job. Floats beside the chat on wide screens and over it on narrow ones.
 */
export function RightPanel({
  detail,
  open,
  onClose,
  className,
}: {
  detail: ThreadDetail;
  open: boolean;
  onClose: () => void;
  className?: string;
}) {
  const [full, setFull] = useState(false);
  const agent = detail.thread.kind === 'agent';
  if (!open) return null;

  return (
    <>
      <button
        type="button"
        aria-label="Close the side panel"
        onClick={onClose}
        className="fixed inset-0 z-30 bg-black/30 backdrop-blur-[2px] xl:hidden"
      />
      <aside
        data-tour="rail"
        className={cn(
          'fixed inset-y-2 right-2 z-40 flex w-[min(400px,calc(100vw-16px))] flex-col overflow-hidden rounded-[28px] bg-panel shadow-float xl:static xl:z-auto xl:h-full',
          full ? 'xl:w-[min(760px,55vw)]' : 'xl:w-[380px]',
          className,
        )}
      >
        <header className="flex shrink-0 items-center gap-3 px-4 pt-4 pb-3">
          {agent ? (
            <div className="min-w-0 flex-1">
              <p className="text-[17px] font-semibold">Your day</p>
              <p className="text-[13px] text-muted-foreground">
                {new Date().toLocaleDateString(undefined, {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })}
              </p>
            </div>
          ) : (
            <>
              <ThreadAvatar
                avatar={detail.thread.avatar}
                size="sm"
                channel={detail.thread.kind === 'routine'}
              />
              <p className="min-w-0 flex-1 truncate text-[16px] font-semibold">
                {detail.thread.title}
              </p>
            </>
          )}
          <button
            type="button"
            onClick={() => setFull((v) => !v)}
            className="hidden size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground xl:flex"
            aria-label={full ? 'Narrow the panel' : 'Widen the panel'}
          >
            {full ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
            aria-label="Close the side panel"
          >
            <X className="size-4.5" />
          </button>
        </header>
        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-3 pb-4">
          {agent ? <TodayRail /> : <Stage detail={detail} />}
        </div>
      </aside>
    </>
  );
}
