'use client';

import type { ThreadListItem } from '@hikiuke/api-client/types';
import { cn } from 'cn';
import {
  Archive,
  ArchiveRestore,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  CircleAlert,
  CircleStop,
  ListChecks,
  MailOpen,
  Pin,
  PinOff,
  Trash2,
} from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useState } from 'react';
import { useUser } from '@/components/shell/user-context';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { useDeleteThread, useUpdateThread } from '@/hooks/use-threads';
import { listTime } from '@/lib/format';
import { ConfirmDelete } from '../confirm-delete';
import { ThreadAvatar } from '../thread-avatar';

/** Three dots that pulse while a job works, like "typing…". */
export function WorkingDots({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-0.5', className)} aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="size-1 animate-pulse rounded-full bg-current"
          style={{ animationDelay: `${i * 160}ms` }}
        />
      ))}
    </span>
  );
}

function StatusTick({ thread, active }: { thread: ThreadListItem; active: boolean }) {
  const status = thread.latestRun?.status;
  if (thread.kind === 'agent' || !status || thread.waiting > 0 || thread.active > 0) return null;
  const tone = active ? 'text-white/85' : '';
  if (status === 'succeeded' || status === 'partly_done') {
    return <CheckCheck className={cn('size-4 text-done', tone)} aria-label="Done" />;
  }
  if (status === 'failed') {
    return (
      <CircleAlert className={cn('size-3.5 text-failed', tone)} aria-label="Couldn't finish" />
    );
  }
  if (status === 'stopped') {
    return <CircleStop className={cn('size-3.5 text-text-3', tone)} aria-label="Stopped" />;
  }
  return null;
}

export function ThreadRow({
  thread,
  active,
  selecting = false,
  selected = false,
  onSelect,
  arrived = false,
}: {
  thread: ThreadListItem;
  active: boolean;
  /** Select mode: a tap toggles the row instead of opening it. */
  selecting?: boolean;
  selected?: boolean;
  /** Toggles this row in the selection (and starts select mode from cmd/shift-click). */
  onSelect?: (threadId: string) => void;
  /** Just appeared (a job from a call, a routine, a hand-off): slides in and glows a moment. */
  arrived?: boolean;
}) {
  const { timeZone } = useUser();
  const update = useUpdateThread();
  const remove = useDeleteThread();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const href = (thread.kind === 'agent' ? '/home' : `/t/${thread.id}`) as Route;
  const working = thread.active > 0 && thread.waiting === 0;
  const canDelete = thread.kind !== 'agent';
  const change = (c: Parameters<typeof update.mutate>[0]['change']) =>
    update.mutate({ threadId: thread.id, change: c });

  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <div className={cn('group relative rounded-2xl', arrived && 'thread-arrived')}>
            <Link
              href={href}
              onClick={(event) => {
                if (selecting || event.metaKey || event.ctrlKey || event.shiftKey) {
                  event.preventDefault();
                  if (thread.kind !== 'agent') onSelect?.(thread.id);
                }
              }}
              aria-pressed={selecting ? selected : undefined}
              className={cn(
                'flex items-center gap-3 rounded-2xl px-2.5 py-2 transition-colors',
                selecting && selected
                  ? 'bg-[var(--accent-color)]/15'
                  : active && !selecting
                    ? 'bg-[var(--accent-color)] text-white'
                    : 'hover:bg-foreground/[0.05] active:bg-foreground/[0.08]',
                selecting && thread.kind === 'agent' && 'opacity-50',
              )}
            >
              <div className="relative">
                <ThreadAvatar avatar={thread.avatar} channel={thread.kind === 'routine'} />
                {selecting && thread.kind !== 'agent' && (
                  <span
                    className={cn(
                      'absolute -right-0.5 -bottom-0.5 flex size-5 items-center justify-center rounded-full ring-2 ring-panel',
                      selected
                        ? 'bg-[var(--accent-color)] text-white'
                        : 'bg-panel text-transparent ring-text-4',
                    )}
                  >
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[15px] font-semibold">{thread.title}</span>
                  {thread.muted && (
                    <BellOff
                      className={cn('size-3.5 shrink-0', active ? 'text-white/70' : 'text-text-3')}
                    />
                  )}
                  <span className="ml-auto flex shrink-0 items-center gap-1 pl-1">
                    <StatusTick thread={thread} active={active} />
                    <span
                      className={cn(
                        'text-[12px] tabular-nums',
                        active ? 'text-white/80' : 'text-muted-foreground',
                      )}
                    >
                      {listTime(thread.lastActivityAt, timeZone)}
                    </span>
                  </span>
                </div>
                <div className="mt-0.5 flex items-center gap-2">
                  <p
                    className={cn(
                      'min-w-0 flex-1 truncate text-[14px]',
                      active ? 'text-white/85' : 'text-muted-foreground',
                    )}
                  >
                    {working ? (
                      <>
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 font-medium',
                            active ? 'text-white' : 'text-[var(--accent-color)]',
                          )}
                        >
                          working
                          <WorkingDots />
                        </span>{' '}
                        {thread.preview.text}
                      </>
                    ) : (
                      <>
                        {thread.preview.actor === 'you' && (
                          <span className={active ? 'text-white' : 'text-foreground'}>You: </span>
                        )}
                        {thread.preview.text}
                      </>
                    )}
                  </p>
                  {thread.waiting > 0 ? (
                    <span
                      className={cn(
                        'flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[12px] font-semibold',
                        active ? 'bg-white text-needs-you' : 'bg-needs-you text-white',
                      )}
                      title="Waiting for you"
                    >
                      {thread.waiting}
                    </span>
                  ) : thread.unread ? (
                    <span
                      className={cn(
                        'size-2.5 shrink-0 rounded-full',
                        thread.muted
                          ? 'bg-text-4'
                          : active
                            ? 'bg-white'
                            : 'bg-[var(--accent-color)]',
                      )}
                      title="New since you last looked"
                    />
                  ) : thread.pinned && thread.kind !== 'agent' ? (
                    <Pin
                      className={cn(
                        'size-3.5 shrink-0 rotate-45',
                        active ? 'text-white/70' : 'text-text-3',
                      )}
                    />
                  ) : null}
                </div>
              </div>
            </Link>
            {canDelete && !selecting && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className={cn(
                  'absolute top-1/2 right-2 hidden -translate-y-1/2 rounded-full p-1.5 shadow-sm group-hover:flex',
                  active
                    ? 'bg-white/20 text-white hover:bg-white/30'
                    : 'bg-panel text-muted-foreground hover:text-failed',
                )}
                aria-label={`Delete ${thread.title}`}
              >
                <Trash2 className="size-3.5" />
              </button>
            )}
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent className="w-52">
          {thread.kind !== 'agent' && (
            <ContextMenuItem onSelect={() => change({ pinned: !thread.pinned })}>
              {thread.pinned ? <PinOff /> : <Pin />}
              {thread.pinned ? 'Unpin' : 'Pin to top'}
            </ContextMenuItem>
          )}
          <ContextMenuItem onSelect={() => change({ muted: !thread.muted })}>
            {thread.muted ? <Bell /> : <BellOff />}
            {thread.muted ? 'Unmute' : 'Mute alerts'}
          </ContextMenuItem>
          {thread.unread && (
            <ContextMenuItem onSelect={() => change({ read: true })}>
              <MailOpen />
              Mark as read
            </ContextMenuItem>
          )}
          {thread.kind !== 'agent' && (
            <ContextMenuItem onSelect={() => change({ archived: !thread.archived })}>
              {thread.archived ? <ArchiveRestore /> : <Archive />}
              {thread.archived ? 'Unarchive' : 'Archive'}
            </ContextMenuItem>
          )}
          {canDelete && onSelect && (
            <ContextMenuItem onSelect={() => onSelect(thread.id)}>
              <ListChecks />
              Select
            </ContextMenuItem>
          )}
          {canDelete && (
            <>
              <ContextMenuSeparator />
              <ContextMenuItem variant="destructive" onSelect={() => setConfirmDelete(true)}>
                <Trash2 />
                Delete
              </ContextMenuItem>
            </>
          )}
        </ContextMenuContent>
      </ContextMenu>
      <ConfirmDelete
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete “${thread.title}”?`}
        onConfirm={() => remove.mutate(thread.id)}
      />
    </>
  );
}
