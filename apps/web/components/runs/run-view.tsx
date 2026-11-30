'use client';

import { queryKeys } from '@hikiuke/api-client/keys';
import type { RunDetail } from '@hikiuke/api-client/types';
import { isActiveRun } from '@hikiuke/core/runs';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowUpRight, CircleStop, FileSearch, RotateCcw } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/page/empty-state';
import { PageBody } from '@/components/page/page-header';
import { Section } from '@/components/page/section';
import { QuestionCard } from '@/components/receipts/question-card';
import { Receipt } from '@/components/receipts/receipt';
import { useUser } from '@/components/shell/user-context';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useRun } from '@/hooks/use-run';
import { duration, formatCost, timeAgo } from '@/lib/format';
import { replayFrames } from '@/lib/replay-frames';
import { api } from '@/lib/web-api';
import { AgentText } from './agent-text';
import { LiveBrowser } from './live-browser';
import { ReplayStrip } from './replay-strip';
import { RunStatusBadge } from './run-status';
import { RunTimeline } from './run-timeline';

const ELAPSED_TICK_MS = 1000;
const SOURCE_LABEL: Record<RunDetail['run']['source'], string> = {
  hand_over: 'Handed over by you',
  routine: 'Started by a routine',
  voice: 'Handed over by voice',
  trap_pack: 'Trap Pack test',
  suggestion: 'From a suggestion you tapped',
  agent: 'Opened by Hikiuke from another job',
};

function useTicking(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), ELAPSED_TICK_MS);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

function RunSkeleton() {
  return (
    <PageBody>
      <div className="space-y-6">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
        <div className="space-y-3 pt-4">
          {['a', 'b', 'c', 'd'].map((key) => (
            <Skeleton key={key} className="h-6 w-full" />
          ))}
        </div>
      </div>
    </PageBody>
  );
}

/**
 * Run detail (surfaces.md): what it was asked, where it stands, what waits on you, what it
 * produced, and the full trail, all live. Stop is one click away while it can still act.
 */
export function RunView({ runId }: { runId: string }) {
  const user = useUser();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data, error, isPending } = useRun(runId);
  const active = data ? isActiveRun(data.run.status) || data.run.status === 'stopping' : false;
  const now = useTicking(active);

  const stop = useMutation({
    mutationFn: () => api.stopRun(runId),
    onSuccess: (result) =>
      toast.success('Stopping', {
        description:
          result.approvalsCancelled > 0
            ? `Cancelled ${result.approvalsCancelled} waiting decision. Aborting what's in flight.`
            : "Aborting what's in flight. Nothing will be sent.",
      }),
    onError: (err) => toast.error("Couldn't stop it", { description: err.message }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.run(user.id, runId) }),
  });
  const again = useMutation({
    mutationFn: () => api.handOver(data?.run.request ?? ''),
    onSuccess: (result) => router.push(`/runs/${result.run.id}`),
    onError: (err) => toast.error("Couldn't start it again", { description: err.message }),
  });

  if (isPending) return <RunSkeleton />;
  if (error || !data) {
    return (
      <PageBody>
        <EmptyState
          icon={FileSearch}
          title="Run not found"
          body="This run doesn't exist, or it belongs to another account."
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/activity">Go to Activity</Link>
            </Button>
          }
        />
      </PageBody>
    );
  }

  const { run, events, approvals, questions, results } = data;
  const waitingApprovals = approvals.filter((a) => a.status === 'pending');
  const openQuestions = questions.filter((q) => q.status === 'open');
  const settledApprovals = approvals.filter((a) => a.status !== 'pending');
  const started = run.startedAt ?? run.createdAt;
  const opened = events.some((e) => e.kind === 'session' && e.payload.status === 'opened');
  const closed = events.some((e) => e.kind === 'session' && e.payload.status === 'closed');
  const browserLive = opened && !closed;
  const frames = replayFrames(events);

  return (
    <PageBody>
      <div className="space-y-8">
        <div className="space-y-4">
          <Link
            href="/activity"
            className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            Activity
          </Link>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 space-y-2">
              {/* A routine's instruction is standing text; what started this run is the headline. */}
              <h1 className="text-[22px] leading-snug tracking-tight">
                {run.source === 'routine' ? run.triggerSummary : run.request}
              </h1>
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
                <RunStatusBadge status={run.status} />
                <span>
                  {run.source === 'routine' && run.routineName
                    ? `Started by your routine “${run.routineName}”`
                    : SOURCE_LABEL[run.source]}
                </span>
                <span suppressHydrationWarning>{timeAgo(run.createdAt, now)}</span>
                <span className="font-mono text-[12px] tabular-nums" suppressHydrationWarning>
                  {duration(started, run.endedAt, now)}
                </span>
                <span className="font-mono text-[12px] tabular-nums">
                  {formatCost(run.costMicros)}
                </span>
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              {active ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-full border-failed/40 text-failed hover:bg-failed/10 hover:text-failed"
                  disabled={stop.isPending || run.status === 'stopping'}
                  onClick={() => stop.mutate()}
                >
                  <CircleStop data-icon="inline-start" />
                  {run.status === 'stopping' ? 'Stopping…' : 'Stop'}
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  disabled={again.isPending}
                  onClick={() => again.mutate()}
                >
                  <RotateCcw data-icon="inline-start" />
                  {again.isPending ? 'Starting…' : 'Run again from the start'}
                </Button>
              )}
            </div>
          </div>
        </div>

        {browserLive && (
          <Section title="Live">
            <LiveBrowser runId={run.id} />
          </Section>
        )}

        {(waitingApprovals.length > 0 || openQuestions.length > 0) && (
          <Section
            title="Waiting on you"
            count={waitingApprovals.length + openQuestions.length}
            tone="needs-you"
          >
            <div className="space-y-3">
              {waitingApprovals.map((a) => (
                <Receipt key={a.id} approval={a} />
              ))}
              {openQuestions.map((q) => (
                <QuestionCard key={q.id} question={q} />
              ))}
            </div>
          </Section>
        )}

        {(run.summary || run.stopReason || results.length > 0) && !active && (
          <Section title="Result">
            <div className="space-y-3">
              {run.summary && (
                <div className="rounded-xl border border-border bg-card px-4 py-3.5">
                  <AgentText text={run.summary} />
                </div>
              )}
              {!run.summary && run.stopReason && (
                <div className="rounded-xl border border-border bg-card px-4 py-3.5 text-[14px] text-muted-foreground">
                  {run.status === 'failed'
                    ? `Couldn't finish: ${run.stopReason}`
                    : `Stopped: ${run.stopReason}. Nothing is waiting to run.`}
                </div>
              )}
              {results.map((r) => (
                <a
                  key={r.id}
                  href={r.url ?? undefined}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 transition-colors hover:border-edge-strong"
                >
                  {r.provider === 'gmail' && (
                    <Image src="/logos/gmail.svg" alt="" width={16} height={16} />
                  )}
                  <span className="min-w-0 flex-1 truncate text-[14px]">{r.title}</span>
                  {r.url && <ArrowUpRight className="size-4 text-muted-foreground" />}
                </a>
              ))}
            </div>
          </Section>
        )}

        {settledApprovals.length > 0 && (
          <Section title="Actions">
            <div className="space-y-3">
              {settledApprovals.map((a) => (
                <Receipt key={a.id} approval={a} />
              ))}
            </div>
          </Section>
        )}

        {frames.length > 0 && !browserLive && (
          <Section title="Replay">
            <ReplayStrip runId={run.id} frames={frames} />
          </Section>
        )}

        <Section title="What it did">
          {events.length === 0 ? (
            <p className="px-2 text-[13px] text-muted-foreground">
              Starting… the first step shows here within a few seconds.
            </p>
          ) : (
            <RunTimeline events={events} summary={run.summary} />
          )}
        </Section>
      </div>
    </PageBody>
  );
}
