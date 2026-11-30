'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { Copy, ExternalLink, Link2, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { useUser } from '@/components/shell/user-context';
import { api } from '@/lib/web-api';

/** A day for a quick look, a week for judging (matches the share route). */
const DAY_CHOICES = [
  { days: 1, label: '1 day' },
  { days: 7, label: '7 days' },
] as const;

function untilLabel(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

async function copyLink(url: string, expiresAt: string) {
  try {
    await navigator.clipboard.writeText(url);
    toast.success('Link copied', {
      description: `Anyone with it can watch this job until ${untilLabel(expiresAt)}.`,
    });
  } catch {
    toast('Copy the link from the box');
  }
}

/**
 * Share a finished job as a read-only replay (PLAN M9): steps, recording and result, with
 * addresses and links masked; no account needed to open it. One live link per job; Stop sharing
 * turns it off at once.
 */
export function ShareReplay({ runId }: { runId: string }) {
  const user = useUser();
  const queryClient = useQueryClient();
  const key = [user.id, 'share', runId];
  const status = useQuery({ queryKey: key, queryFn: () => api.shareStatus(runId) });
  const [days, setDays] = useState<1 | 7>(7);
  // The link itself exists only here, right after it's made: the server keeps just its hash.
  const [made, setMade] = useState<{ url: string; expiresAt: string } | null>(null);

  const share = useMutation({
    mutationFn: () => api.shareRun(runId, days),
    onSuccess: async (link) => {
      setMade(link);
      await copyLink(link.url, link.expiresAt);
      void queryClient.invalidateQueries({ queryKey: key });
    },
    onError: (error) => toast.error("Couldn't make a link", { description: error.message }),
  });
  const stop = useMutation({
    mutationFn: () => api.stopSharing(runId),
    onSuccess: () => {
      setMade(null);
      toast('Stopped sharing', { description: 'The link no longer opens.' });
      void queryClient.invalidateQueries({ queryKey: key });
    },
  });

  const live = status.data?.link ?? null;
  if (status.isPending) return null;

  return (
    <div className="space-y-2.5 rounded-2xl bg-panel-raised p-3.5">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-color)]/15 text-[var(--accent-color)]">
          <Link2 className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="text-[14px] font-semibold">
            {live ? `Shared until ${untilLabel(live.expiresAt)}` : 'Share a replay'}
          </p>
          <p className="text-[12.5px] leading-snug text-muted-foreground">
            {live
              ? `${live.views === 1 ? 'Opened once' : `Opened ${live.views} times`}. Read-only; addresses and links are masked.`
              : 'A read-only page of the steps, recording and result. No account needed; addresses and links are masked.'}
          </p>
        </div>
      </div>

      {made && live && (
        <div className="flex items-center gap-1.5 rounded-xl bg-foreground/[0.06] py-1 pr-1 pl-3">
          <input
            readOnly
            value={made.url}
            onFocus={(e) => e.currentTarget.select()}
            className="min-w-0 flex-1 bg-transparent font-mono text-[12px] outline-none"
            aria-label="Replay link"
          />
          <button
            type="button"
            onClick={() => void copyLink(made.url, made.expiresAt)}
            className="flex size-8 items-center justify-center rounded-lg hover:bg-foreground/[0.08]"
            aria-label="Copy link"
          >
            <Copy className="size-4" />
          </button>
          <a
            href={made.url}
            target="_blank"
            rel="noopener"
            className="flex size-8 items-center justify-center rounded-lg hover:bg-foreground/[0.08]"
            aria-label="Open the replay"
          >
            <ExternalLink className="size-4" />
          </a>
        </div>
      )}

      <div className="flex items-center gap-2">
        {!live && (
          <fieldset className="flex rounded-full bg-foreground/[0.06] p-0.5">
            <legend className="sr-only">How long the link works</legend>
            {DAY_CHOICES.map((choice) => (
              <button
                key={choice.days}
                type="button"
                aria-pressed={days === choice.days}
                onClick={() => setDays(choice.days)}
                className={cn(
                  'rounded-full px-3 py-1 text-[12.5px] font-medium transition-colors',
                  days === choice.days
                    ? 'bg-panel text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {choice.label}
              </button>
            ))}
          </fieldset>
        )}
        <button
          type="button"
          onClick={() => share.mutate()}
          disabled={share.isPending}
          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-color)] px-3.5 py-1.5 text-[13px] font-semibold text-white transition-transform hover:scale-[1.03] disabled:opacity-60"
        >
          {share.isPending && <Loader2 className="size-3.5 animate-spin" />}
          {live ? 'New link' : 'Copy link'}
        </button>
        {live && (
          <button
            type="button"
            onClick={() => stop.mutate()}
            disabled={stop.isPending}
            className="rounded-full px-3 py-1.5 text-[13px] font-semibold text-failed hover:bg-failed/10"
          >
            Stop sharing
          </button>
        )}
      </div>
    </div>
  );
}
