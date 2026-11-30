'use client';

import type { ThreadDetail, ThreadRunView } from '@hikiuke/api-client/types';
import { ATTACHMENTS_ONLY_TEXT, ownerMessage } from '@hikiuke/core/attachments';
import { isActiveRun, RUN_STATUS_LABEL } from '@hikiuke/core/runs';
import { cn } from 'cn';
import { ArrowUpRight } from 'lucide-react';
import { useState } from 'react';
import { AgentText } from '@/components/runs/agent-text';
import { LiveBrowser } from '@/components/runs/live-browser';
import { RecordingPlayer } from '@/components/runs/recording-player';
import { RunTimeline } from '@/components/runs/run-timeline';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { duration, formatCost, timeAgo } from '@/lib/format';
import { replayFrames } from '@/lib/replay-frames';
import { browserOpen } from '../thread/build-items';
import { ShareReplay } from './share-replay';

/** The owner's words for the About tab, with any files named. */
function askedLine(request: string): string {
  const { text, attachments } = ownerMessage(request);
  if (attachments.length === 0) return text;
  const names = attachments.map((a) => a.name).join(', ');
  return text === ATTACHMENTS_ONLY_TEXT ? `Sent ${names}` : `${text} (with ${names})`;
}

const SOURCE_LABEL: Record<string, string> = {
  hand_over: 'You handed it over',
  routine: 'A routine started it',
  voice: 'You handed it over by voice',
  trap_pack: 'A Trap Pack test',
  suggestion: 'From a suggestion you tapped',
  agent: 'Hikiuke opened it from another job',
};

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border py-2.5 last:border-0">
      <span className="text-[13.5px] text-muted-foreground">{label}</span>
      <span className="text-right text-[13.5px] font-medium">{children}</span>
    </div>
  );
}

/** The result on a light "paper" sheet, even in dark mode (Wabi's mini app). */
function Paper({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-white p-5 text-[#16171a] shadow-bubble ring-1 ring-black/5 [&_a]:text-[#2f6feb]">
      {children}
    </div>
  );
}

/**
 * The job's stage (messenger.md §7): the live browser or its recording, the result, every step,
 * and what started it. Tabs appear only when they have something to show.
 */
export function Stage({ detail }: { detail: ThreadDetail }) {
  const [index, setIndex] = useState<number | null>(null);
  const runs = detail.runs;
  if (runs.length === 0) {
    return <p className="px-2 py-6 text-[14px] text-muted-foreground">Nothing has run here yet.</p>;
  }
  const selected: ThreadRunView = runs[index ?? runs.length - 1] ?? (runs.at(-1) as ThreadRunView);
  const run = selected.run;
  const live = isActiveRun(run.status) && browserOpen(selected.events);
  const frames = replayFrames(selected.events);
  const hasResult = Boolean(run.summary) || selected.results.length > 0;
  const defaultTab = live
    ? 'live'
    : frames.length > 0
      ? 'recording'
      : hasResult
        ? 'result'
        : 'steps';

  return (
    <div className="space-y-3">
      {runs.length > 1 && (
        <div className="scrollbar-none flex gap-1.5 overflow-x-auto px-1">
          {runs.map((r, i) => (
            <button
              key={r.run.id}
              type="button"
              onClick={() => setIndex(i)}
              className={cn(
                'shrink-0 rounded-full px-3 py-1 text-[12.5px] font-medium',
                r.run.id === run.id
                  ? 'bg-[var(--accent-color)] text-white'
                  : 'bg-foreground/[0.06] text-muted-foreground hover:text-foreground',
              )}
            >
              {i === runs.length - 1 ? 'Latest' : `Run ${i + 1}`}
            </button>
          ))}
        </div>
      )}
      <Tabs key={`${run.id}-${defaultTab}`} defaultValue={defaultTab}>
        <TabsList className="w-full">
          {live && <TabsTrigger value="live">Live</TabsTrigger>}
          {!live && frames.length > 0 && <TabsTrigger value="recording">Recording</TabsTrigger>}
          {hasResult && <TabsTrigger value="result">Result</TabsTrigger>}
          <TabsTrigger value="steps">Steps</TabsTrigger>
          <TabsTrigger value="about">About</TabsTrigger>
        </TabsList>
        {live && (
          <TabsContent value="live" className="mt-3">
            <LiveBrowser runId={run.id} />
          </TabsContent>
        )}
        {!live && frames.length > 0 && (
          <TabsContent value="recording" className="mt-3">
            <RecordingPlayer runId={run.id} frames={frames} />
          </TabsContent>
        )}
        {hasResult && (
          <TabsContent value="result" className="mt-3 space-y-3">
            {run.summary && (
              <Paper>
                <p className="mb-2 font-mono text-[11px] tracking-[0.12em] text-[#6f7378] uppercase">
                  {RUN_STATUS_LABEL[run.status]} · {run.endedAt ? timeAgo(run.endedAt) : ''}
                </p>
                <div className="text-[15px] leading-relaxed [&_li]:my-0.5 [&_p]:my-2">
                  <AgentText text={run.summary} />
                </div>
              </Paper>
            )}
            {selected.results.map((result) => (
              <a
                key={result.id}
                href={result.url ?? undefined}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between gap-3 rounded-2xl bg-panel-raised px-4 py-3 hover:bg-foreground/[0.06]"
              >
                <span className="min-w-0">
                  <span className="block text-[12px] text-muted-foreground">
                    {result.kind.replaceAll('_', ' ')}
                  </span>
                  <span className="block truncate text-[14px] font-semibold">{result.title}</span>
                </span>
                {result.url && <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" />}
              </a>
            ))}
          </TabsContent>
        )}
        <TabsContent value="steps" className="mt-3">
          <div className="rounded-2xl bg-panel-raised p-2">
            <RunTimeline events={selected.events} summary={run.summary} />
          </div>
        </TabsContent>
        <TabsContent value="about" className="mt-3">
          <div className="rounded-2xl bg-panel-raised px-4 py-1">
            <Row label="Started by">{SOURCE_LABEL[run.source] ?? run.source}</Row>
            {run.routineName && <Row label="Routine">{run.routineName}</Row>}
            <Row label="Status">{RUN_STATUS_LABEL[run.status]}</Row>
            <Row label="Started">{timeAgo(run.createdAt)}</Row>
            {run.startedAt && <Row label="Took">{duration(run.startedAt, run.endedAt)}</Row>}
            <Row label="Steps">{run.stepCount}</Row>
            <Row label="Model cost">{formatCost(run.costMicros)}</Row>
            <Row label="Asked">
              <span className="line-clamp-3 max-w-[220px] font-normal">
                {askedLine(run.request)}
              </span>
            </Row>
          </div>
          <a
            href={`/api/v1/runs/${run.id}/trace`}
            className="mt-3 inline-flex items-center gap-1.5 px-1 text-[13px] font-semibold text-[var(--accent-color)] hover:underline"
          >
            Export the redacted trace
            <ArrowUpRight className="size-3.5" />
          </a>
        </TabsContent>
      </Tabs>
      {!isActiveRun(run.status) && run.status !== 'stopping' && <ShareReplay runId={run.id} />}
    </div>
  );
}
