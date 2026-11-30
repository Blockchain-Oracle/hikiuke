'use client';

import { queryKeys } from '@hikiuke/api-client/keys';
import type { ApprovalView } from '@hikiuke/api-client/types';
import { ACTION_KIND_LABEL, type ActionKind } from '@hikiuke/core/actions';
import { SEND_UNDO_WINDOW_MS } from '@hikiuke/core/constants';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { ArrowUpRight, Check, Globe, Pencil, X } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { type KeyboardEvent, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useUser } from '@/components/shell/user-context';
import { Button } from '@/components/ui/button';
import { timeLeft } from '@/lib/format';
import { api } from '@/lib/web-api';
import { ReceiptFields, receiptCopy } from './receipt-details';

const TICK_MS = 1000;
/** Sends wait out an undo window after Approve; other actions go ahead at once. */
const UNDOABLE: readonly ActionKind[] = ['send_email', 'chat_post'];

/** Re-renders every second while something on the card is counting down. */
function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

/** What happened after the decision, in plain words (flows.md §2). */
function outcomeLine(
  approval: ApprovalView,
  undoSecondsLeft: number,
): { text: string; tone: string } {
  const reason = (approval.outcome as { reason?: string } | null)?.reason;
  const copy = receiptCopy(approval.preview);
  switch (approval.status) {
    case 'approved':
      return undoSecondsLeft > 0
        ? { text: `Approved. Going ahead in ${undoSecondsLeft}s.`, tone: 'text-done' }
        : { text: 'Approved. Doing it now…', tone: 'text-done' };
    case 'executing':
      return { text: 'Doing it now…', tone: 'text-running' };
    case 'done':
      return {
        text: approval.decidedOn === 'rule' ? copy.doneAlone : copy.done,
        tone: 'text-done',
      };
    case 'declined':
      return {
        text: `Declined${reason ? `: ${reason}` : ''}. ${copy.nothingHappened}`,
        tone: 'text-failed',
      };
    case 'expired':
      return { text: `Expired. ${copy.nothingHappened}`, tone: 'text-muted-foreground' };
    case 'not_run':
      return {
        text: `Not done${reason ? `: ${reason}` : ''}. ${copy.nothingHappened}`,
        tone: 'text-muted-foreground',
      };
    case 'uncertain':
      return {
        text: 'Checking whether it went through, before anything is retried…',
        tone: 'text-needs-you',
      };
    default:
      return { text: '', tone: '' };
  }
}

/**
 * The Read-back Receipt (look.md, the signature element): the exact recipients and words of an
 * action, why it is being asked, how long the question stays open and what can be undone. Approve
 * binds to the hash of exactly what is shown. Enter approves, Esc declines.
 */
export function Receipt({
  approval,
  showRunLink = false,
  runTitle,
}: {
  approval: ApprovalView;
  showRunLink?: boolean;
  runTitle?: string;
}) {
  const user = useUser();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const preview = approval.preview;
  const editableBody = preview.type === 'email_reply' ? preview.body : null;
  const [draft, setDraft] = useState(editableBody ?? '');
  const pending = approval.status === 'pending';
  const undoable = UNDOABLE.includes(approval.actionKind);
  const copy = receiptCopy(preview);

  const decidedAt = approval.decidedAt ? new Date(approval.decidedAt).getTime() : 0;
  const inUndoWindow =
    undoable &&
    approval.status === 'approved' &&
    !approval.deliveredAt &&
    decidedAt + SEND_UNDO_WINDOW_MS > Date.now();
  const now = useNow(pending || inUndoWindow);
  const undoSecondsLeft = Math.max(0, Math.ceil((decidedAt + SEND_UNDO_WINDOW_MS - now) / TICK_MS));

  const created = new Date(approval.createdAt).getTime();
  const expires = new Date(approval.expiresAt).getTime();
  const remaining = Math.min(1, Math.max(0, (expires - now) / (expires - created)));

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.run(user.id, approval.runId) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.needsYou(user.id) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.summary(user.id) });
  };
  const onError = (error: Error) => {
    toast.error("That didn't go through", { description: error.message });
    refresh();
  };

  const decide = useMutation({
    mutationFn: (decision: 'approve' | 'decline') =>
      api.decide(approval.id, decision, approval.actionHash),
    onSuccess: (_, decision) => {
      if (decision === 'approve' && !undoable) {
        toast.success('Approved', { description: 'It goes ahead now.' });
      } else if (decision === 'approve') {
        // The card may leave the screen (Needs you moves it to Handled), so Undo lives on the toast
        // too and calls the API directly rather than through this component.
        toast.success('Approved', {
          description: 'It goes out in 20 seconds. You can undo until then.',
          duration: SEND_UNDO_WINDOW_MS,
          action: {
            label: 'Undo',
            onClick: () => {
              api
                .undoDecision(approval.id)
                .then(() =>
                  toast('Undone', { description: 'It is waiting for your decision again.' }),
                )
                .catch((error: Error) =>
                  toast.error('Too late to undo', { description: error.message }),
                )
                .finally(refresh);
            },
          },
        });
      } else {
        toast('Declined', {
          description: `${copy.nothingHappened} The job carries on without it.`,
        });
      }
    },
    onError,
    onSettled: refresh,
  });
  const undo = useMutation({
    mutationFn: () => api.undoDecision(approval.id),
    onSuccess: () => toast('Undone', { description: 'It is waiting for your decision again.' }),
    onError,
    onSettled: refresh,
  });
  const edit = useMutation({
    mutationFn: () => api.editApproval(approval.id, draft),
    onSuccess: () => {
      setEditing(false);
      toast('Saved', { description: 'Approve when it reads right.' });
    },
    onError,
    onSettled: refresh,
  });
  const busy = decide.isPending || undo.isPending || edit.isPending;

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!pending || editing || busy || event.target !== event.currentTarget) return;
    if (event.key === 'Enter') decide.mutate('approve');
    if (event.key === 'Escape') decide.mutate('decline');
  }

  const outcome = outcomeLine(approval, undoSecondsLeft);

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Enter and Esc are shortcuts for the Approve and Decline buttons inside.
    <div
      id={`approval-${approval.id}`}
      tabIndex={pending ? 0 : -1}
      onKeyDown={onKeyDown}
      className={cn(
        'relative scroll-mt-20 overflow-hidden rounded-xl border bg-card outline-none transition-[border-color,box-shadow] duration-300 focus-visible:ring-2 focus-visible:ring-ring',
        pending ? 'border-needs-you/45 shadow-float' : 'border-border',
      )}
    >
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {copy.logo ? (
            <Image src={copy.logo} alt="" width={16} height={16} className="shrink-0" />
          ) : (
            <Globe className="size-4 shrink-0 text-muted-foreground" />
          )}
          <span className="truncate text-[14px] font-medium">
            {ACTION_KIND_LABEL[approval.actionKind]}
            {showRunLink && runTitle ? (
              <span className="font-normal text-muted-foreground"> · {runTitle}</span>
            ) : null}
          </span>
        </div>
        <span
          className={cn(
            'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium',
            pending ? 'bg-needs-you/12 text-needs-you' : 'bg-secondary text-muted-foreground',
          )}
        >
          {pending ? `Needs you · expires ${timeLeft(approval.expiresAt, now)}` : 'Decided'}
        </span>
      </div>

      <dl className="border-b border-border px-4 py-2.5 font-mono text-[12.5px] leading-5">
        <ReceiptFields preview={preview} />
      </dl>

      <div
        className={cn(
          'bg-secondary/40 px-4 py-3',
          (preview.type === 'browser_action' || preview.type === 'app_action') && 'hidden',
        )}
      >
        {preview.type !== 'email_reply' ? null : editing ? (
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            rows={Math.min(14, Math.max(5, draft.split('\n').length + 1))}
            className="block w-full resize-y rounded-md border border-border bg-card px-3 py-2 font-mono text-[13px] leading-6 outline-none focus:border-edge-strong"
            aria-label="Reply text"
          />
        ) : (
          <p className="whitespace-pre-wrap font-mono text-[13px] leading-6">{preview.body}</p>
        )}
        {preview.type === 'github_comment' && (
          <p className="whitespace-pre-wrap font-mono text-[13px] leading-6">{preview.body}</p>
        )}
        {preview.type === 'github_review' && (
          <>
            <p className="whitespace-pre-wrap font-mono text-[13px] leading-6">{preview.body}</p>
            {preview.comments.map((comment) => (
              <div
                key={`${comment.path}:${comment.line}`}
                className="mt-3 rounded-md border border-border bg-card px-3 py-2"
              >
                <p className="font-mono text-[11.5px] text-text-3">
                  {comment.path}:{comment.line}
                </p>
                <p className="mt-1 whitespace-pre-wrap font-mono text-[12.5px] leading-5">
                  {comment.body}
                </p>
              </div>
            ))}
          </>
        )}
        {preview.type !== 'browser_action' && preview.type !== 'app_action' && (
          <p className="mt-3 first:mt-0 whitespace-pre-wrap font-mono text-[12px] leading-5 text-text-3">
            {preview.footer}
          </p>
        )}
      </div>

      <ul className="space-y-1 border-t border-border px-4 py-3 text-[12.5px] text-muted-foreground">
        <li>{approval.basis}</li>
        {pending && preview.askReason ? <li>Asking because: {preview.askReason}</li> : null}
        {pending && undoable ? (
          <li>After you approve, you have 20 seconds to undo before it goes out.</li>
        ) : null}
      </ul>

      <div className="border-t border-border">
        {pending ? (
          <div className="flex flex-wrap items-center gap-2 p-3">
            {editing ? (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => {
                    setDraft(editableBody ?? '');
                    setEditing(false);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  className="ml-auto"
                  disabled={busy || draft.trim().length === 0}
                  onClick={() => edit.mutate()}
                >
                  {edit.isPending ? 'Saving…' : 'Save text'}
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => decide.mutate('decline')}
                >
                  <X data-icon="inline-start" />
                  Decline
                  <kbd className="ml-1 hidden rounded border border-border px-1 font-mono text-[10px] text-text-3 sm:inline">
                    esc
                  </kbd>
                </Button>
                {editableBody !== null && (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => setEditing(true)}
                  >
                    <Pencil data-icon="inline-start" />
                    Edit
                  </Button>
                )}
                <Button
                  size="sm"
                  className="ml-auto"
                  disabled={busy}
                  onClick={() => decide.mutate('approve')}
                >
                  <Check data-icon="inline-start" />
                  {decide.isPending ? 'Approving…' : copy.approveLabel}
                </Button>
              </>
            )}
          </div>
        ) : (
          <div
            className="flex items-center justify-between gap-3 px-4 py-3 text-[13px]"
            role="status"
          >
            <span className={cn('font-medium', outcome.tone)}>{outcome.text}</span>
            <span className="flex shrink-0 items-center gap-3">
              {inUndoWindow && undoSecondsLeft > 0 && (
                <Button variant="outline" size="sm" disabled={busy} onClick={() => undo.mutate()}>
                  Undo
                </Button>
              )}
              {approval.status === 'done' && copy.openUrl && (
                <a
                  href={copy.openUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                >
                  {copy.openLabel}
                  <ArrowUpRight className="size-3.5" />
                </a>
              )}
              {showRunLink && (
                <Link
                  href={`/runs/${approval.runId}`}
                  className="text-muted-foreground hover:text-foreground"
                >
                  Open run
                </Link>
              )}
            </span>
          </div>
        )}
      </div>

      {pending && (
        <div className="absolute inset-x-0 bottom-0 h-px bg-border" aria-hidden="true">
          {/* The first paint's clock differs between server and browser by a moment. */}
          <div
            className="h-full bg-needs-you/70"
            style={{ width: `${Math.round(remaining * 1000) / 10}%` }}
            suppressHydrationWarning
          />
        </div>
      )}
    </div>
  );
}
