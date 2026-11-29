'use client';

import { queryKeys } from '@hikiuke/api-client/keys';
import type { ThreadListItem } from '@hikiuke/api-client/types';
import { useQueryClient } from '@tanstack/react-query';
import { Archive, BellOff, MailOpen, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { useUser } from '@/components/shell/user-context';
import { api } from '@/lib/web-api';
import { ConfirmDelete } from '../confirm-delete';

type BulkAction = 'read' | 'mute' | 'archive' | 'delete';

const DONE_WORDS: Record<BulkAction, string> = {
  read: 'marked read',
  mute: 'muted',
  archive: 'archived',
  delete: 'deleted',
};

function plural(n: number) {
  return `${n} ${n === 1 ? 'thread' : 'threads'}`;
}

/**
 * Acting on several threads at once (Abu, Nov 30): mark read, mute, archive or delete. A thread
 * with a job still working is left alone and named, never stopped behind your back.
 */
export function SelectionBar({
  selected,
  threads,
  onDone,
}: {
  selected: Set<string>;
  threads: ThreadListItem[];
  onDone: () => void;
}) {
  const user = useUser();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const chosen = threads.filter((t) => selected.has(t.id) && t.kind !== 'agent');

  async function run(action: BulkAction) {
    const working = action === 'delete' ? chosen.filter((t) => t.active > 0) : [];
    const targets = chosen.filter((t) => !working.includes(t));
    setBusy(true);
    const results = await Promise.allSettled(
      targets.map((t) =>
        action === 'delete'
          ? api.deleteThread(t.id)
          : api.updateThread(
              t.id,
              action === 'read'
                ? { read: true }
                : action === 'mute'
                  ? { muted: true }
                  : { archived: true },
            ),
      ),
    );
    setBusy(false);
    const failed = results.filter((r) => r.status === 'rejected').length;
    const done = targets.length - failed;
    await queryClient.invalidateQueries({ queryKey: queryKeys.threads(user.id) });
    await queryClient.invalidateQueries({ queryKey: queryKeys.archivedThreads(user.id) });
    toast.success(`${plural(done)} ${DONE_WORDS[action]}`, {
      description:
        working.length > 0
          ? `Left alone because a job is still working: ${working.map((t) => `“${t.title}”`).join(', ')}.`
          : failed > 0
            ? `${plural(failed)} couldn't be changed. Try those again.`
            : undefined,
    });
    onDone();
  }

  const disabled = busy || chosen.length === 0;
  const button =
    'flex flex-1 flex-col items-center gap-1 rounded-xl py-1.5 text-[11.5px] font-medium transition-colors hover:bg-foreground/[0.06] disabled:opacity-40';

  return (
    <div className="absolute inset-x-3 bottom-3 z-10 rounded-2xl bg-panel p-1.5 shadow-float ring-1 ring-border">
      <div className="flex items-center justify-between px-2 pt-0.5 pb-1.5">
        <span className="text-[13.5px] font-semibold">
          {chosen.length === 0 ? 'Tap threads to select them' : `${plural(chosen.length)} selected`}
        </span>
        <button
          type="button"
          onClick={onDone}
          className="flex size-7 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/[0.06]"
          aria-label="Stop selecting"
        >
          <X className="size-4" />
        </button>
      </div>
      <div className="flex gap-1">
        <button
          type="button"
          className={button}
          disabled={disabled}
          onClick={() => void run('read')}
        >
          <MailOpen className="size-4.5" />
          Mark read
        </button>
        <button
          type="button"
          className={button}
          disabled={disabled}
          onClick={() => void run('mute')}
        >
          <BellOff className="size-4.5" />
          Mute
        </button>
        <button
          type="button"
          className={button}
          disabled={disabled}
          onClick={() => void run('archive')}
        >
          <Archive className="size-4.5" />
          Archive
        </button>
        <button
          type="button"
          className={`${button} text-failed`}
          disabled={disabled}
          onClick={() => setConfirming(true)}
        >
          <Trash2 className="size-4.5" />
          Delete
        </button>
      </div>
      <ConfirmDelete
        open={confirming}
        onOpenChange={setConfirming}
        title={`Delete ${plural(chosen.length)}?`}
        onConfirm={() => void run('delete')}
      />
    </div>
  );
}
