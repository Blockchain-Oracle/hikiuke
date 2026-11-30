'use client';

import { queryKeys } from '@hikiuke/api-client/keys';
import type { ScheduledCallView } from '@hikiuke/api-client/types';
import type { ScheduledCallStatus } from '@hikiuke/core/calls';
import { instantToLocal, localToInstant } from '@hikiuke/core/zoned-time';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { Loader2, Phone, PhoneMissed, PhoneOff } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useUser } from '@/components/shell/user-context';
import { CardBubble } from './bubbles';

/** After the call's time, how soon to look for its outcome, and how often while it rings. */
const DUE_CHECK_DELAY_MS = 5_000;
const CALLING_POLL_MS = 10_000;
/** setTimeout can't wait longer than this; a far-off call is checked again when the page reloads. */
const MAX_TIMER_MS = 2_147_000_000;
/** "Call again" from a missed call defaults to a couple of minutes from now. */
const CALL_AGAIN_DELAY_MS = 2 * 60_000;

const STATUS: Record<ScheduledCallStatus, { label: string; tone: string }> = {
  proposed: { label: 'Confirm the time', tone: 'text-needs-you' },
  scheduled: { label: 'Scheduled', tone: 'text-[var(--accent-color)]' },
  calling: { label: 'Calling you now', tone: 'text-running' },
  done: { label: 'Done', tone: 'text-done' },
  missed: { label: 'Missed', tone: 'text-failed' },
  cancelled: { label: 'Cancelled', tone: 'text-muted-foreground' },
  failed: { label: "Didn't ring", tone: 'text-failed' },
};

function whenLabel(at: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(at));
}

async function changeCall(callId: string, change: Record<string, unknown>) {
  const response = await fetch(`/api/v1/calls/${callId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(change),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error?.message ?? "Couldn't change the call. Try again.");
}

/**
 * A phone call the owner asked for (core/calls.ts): the date and time to confirm or change, the
 * number it will ring (theirs, added here if missing), Cancel, and what happened afterwards.
 */
export function CallCard({ call, threadId }: { call: ScheduledCallView; threadId: string }) {
  const { id: userId, timeZone } = useUser();
  const zone = timeZone ?? 'UTC';
  const queryClient = useQueryClient();
  const retry = call.status === 'missed' || call.status === 'failed';
  const editable = call.status === 'proposed' || call.status === 'scheduled' || retry;
  const startLocal = instantToLocal(
    retry ? new Date(Date.now() + CALL_AGAIN_DELAY_MS) : new Date(call.at),
    zone,
  );
  const [date, setDate] = useState(startLocal.slice(0, 10));
  const [time, setTime] = useState(startLocal.slice(11, 16));
  const [number, setNumber] = useState('');
  // When it misses or fails, Call again starts from a couple of minutes from now, not the old time.
  useEffect(() => {
    if (!retry) return;
    const soon = instantToLocal(new Date(Date.now() + CALL_AGAIN_DELAY_MS), zone);
    setDate(soon.slice(0, 10));
    setTime(soon.slice(11, 16));
  }, [retry, zone]);
  const changed = `${date}T${time}` !== instantToLocal(new Date(call.at), zone);

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.thread(userId, threadId) });
  const schedule = useMutation({
    mutationFn: () =>
      changeCall(call.id, {
        action: 'schedule',
        at: localToInstant(`${date}T${time}`, zone).toISOString(),
        ...(call.phone ? {} : { phoneNumber: number }),
      }),
    onSuccess: () => {
      toast.success('Call scheduled', {
        description: `Hikiuke will ring you ${whenLabel(localToInstant(`${date}T${time}`, zone).toISOString(), zone)}.`,
      });
      void refresh();
    },
    onError: (error) => toast.error(error.message),
  });
  const cancel = useMutation({
    mutationFn: () => changeCall(call.id, { action: 'cancel' }),
    onSuccess: () => void refresh(),
    onError: (error) => toast.error(error.message),
  });

  // The worker changes the call without a run event, so the card looks for itself: once when it's
  // due, then every few seconds while it rings.
  useEffect(() => {
    const check = () =>
      void queryClient.invalidateQueries({ queryKey: queryKeys.thread(userId, threadId) });
    if (call.status === 'calling') {
      const timer = setInterval(check, CALLING_POLL_MS);
      return () => clearInterval(timer);
    }
    if (call.status !== 'scheduled') return;
    const wait = new Date(call.at).getTime() - Date.now() + DUE_CHECK_DELAY_MS;
    if (wait > MAX_TIMER_MS) return;
    const timer = setTimeout(check, Math.max(0, wait));
    return () => clearTimeout(timer);
  }, [call.status, call.at, queryClient, threadId, userId]);

  const status = STATUS[call.status];
  const Icon =
    call.status === 'missed' ? PhoneMissed : call.status === 'cancelled' ? PhoneOff : Phone;
  const busy = schedule.isPending || cancel.isPending;
  const primary =
    call.status === 'proposed'
      ? 'Confirm call'
      : retry
        ? 'Call again'
        : changed
          ? 'Save new time'
          : null;

  return (
    <CardBubble>
      <div className="space-y-3 p-4">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-color)]/15 text-[var(--accent-color)]">
            {call.status === 'calling' ? (
              <Loader2 className="size-5 animate-spin" />
            ) : (
              <Icon className="size-5" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className={cn('text-[12.5px] font-semibold', status.tone)}>
              Phone call · {status.label}
            </p>
            <p className="text-[15px] font-semibold">About {call.topic}</p>
            <p className="text-[13px] text-muted-foreground">
              {call.status === 'done' || call.status === 'calling' || call.status === 'cancelled'
                ? whenLabel(call.at, zone)
                : call.phone
                  ? `It will ring ${call.phone}`
                  : 'It rings your own number, nobody else'}
            </p>
            {call.outcome && <p className="mt-1 text-[13px] text-failed">{call.outcome}</p>}
          </div>
        </div>

        {editable && (
          <div className="flex flex-wrap gap-2">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="h-9 rounded-xl bg-foreground/[0.06] px-3 text-[14px] outline-none focus:ring-2 focus:ring-[var(--accent-color)]/50"
              aria-label="Date"
            />
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="h-9 rounded-xl bg-foreground/[0.06] px-3 text-[14px] outline-none focus:ring-2 focus:ring-[var(--accent-color)]/50"
              aria-label="Time"
            />
            {!call.phone && (
              <input
                type="tel"
                value={number}
                onChange={(e) => setNumber(e.target.value)}
                placeholder="Your number, e.g. +234 803 123 4567"
                className="h-9 min-w-[220px] flex-1 rounded-xl bg-foreground/[0.06] px-3 text-[14px] outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-[var(--accent-color)]/50"
                aria-label="Your phone number"
              />
            )}
          </div>
        )}

        <div className="flex items-center gap-2">
          {editable && primary && (
            <button
              type="button"
              onClick={() => schedule.mutate()}
              disabled={busy || (!call.phone && number.trim().length < 8)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-color)] px-4 py-1.5 text-[13.5px] font-semibold text-white transition-transform hover:scale-[1.03] disabled:opacity-50"
            >
              {schedule.isPending && <Loader2 className="size-3.5 animate-spin" />}
              {primary}
            </button>
          )}
          {(call.status === 'proposed' || call.status === 'scheduled') && (
            <button
              type="button"
              onClick={() => cancel.mutate()}
              disabled={busy}
              className="rounded-full px-3 py-1.5 text-[13.5px] font-semibold text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
            >
              {call.status === 'proposed' ? 'Not now' : 'Cancel call'}
            </button>
          )}
          {call.status === 'done' && (
            <Link
              href={'/home' as const}
              className="text-[13.5px] font-semibold text-[var(--accent-color)] hover:underline"
            >
              Recording and transcript in Hikiuke
            </Link>
          )}
        </div>
      </div>
    </CardBubble>
  );
}
