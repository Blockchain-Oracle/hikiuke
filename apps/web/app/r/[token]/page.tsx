import type { ApprovalStatus } from '@hikiuke/core/actions';
import { RUN_STATUS_LABEL } from '@hikiuke/core/runs';
import { cn } from 'cn';
import { Paperclip, Stamp } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { AgentText } from '@/components/runs/agent-text';
import { RecordingPlayer } from '@/components/runs/recording-player';
import { RunTimeline } from '@/components/runs/run-timeline';
import { duration, formatCost } from '@/lib/format';
import { replayFrames } from '@/lib/replay-frames';
import { countView, loadPublicReplay } from '@/lib/server/replay';
import { ReplayHeader } from './replay-header';

const DESCRIPTION_MAX_CHARS = 180;

const SOURCE_LABEL: Record<string, string> = {
  hand_over: 'Its owner handed it over',
  voice: 'Its owner handed it over on a call',
  routine: 'A routine started it',
  suggestion: 'Started from a suggestion',
  trap_pack: 'A Trap Pack run',
  agent: 'Hikiuke opened it from another job',
};

const DECISION_LABEL: Record<ApprovalStatus, string> = {
  pending: 'Was waiting',
  approved: 'Approved',
  declined: 'Declined',
  expired: 'Expired unanswered',
  executing: 'Approved',
  done: 'Approved and done',
  not_run: "Approved, didn't run",
  uncertain: 'Approved, outcome unclear',
};

const DECISION_TONE: Partial<Record<ApprovalStatus, string>> = {
  done: 'text-done',
  approved: 'text-done',
  executing: 'text-done',
  declined: 'text-failed',
  not_run: 'text-failed',
};

type Props = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const replay = await loadPublicReplay((await params).token);
  return {
    title: replay ? `${replay.run.title} · a replay` : 'Replay link',
    description: replay?.run.summary?.slice(0, DESCRIPTION_MAX_CHARS),
    robots: { index: false, follow: false },
  };
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="px-1 text-[13px] font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * A finished job, shared by its owner as a read-only page (PLAN M9): what was asked, the
 * recording, every step, what it asked before acting, and the result. No account needed.
 */
export default async function ReplayPage({ params }: Props) {
  const replay = await loadPublicReplay((await params).token);
  if (!replay) notFound();
  await countView(replay.linkId);
  const { run, events, decisions, results } = replay;
  const frames = replayFrames(events);
  const until = new Date(replay.expiresAt).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
  });

  return (
    <div className="min-h-svh">
      <ReplayHeader />
      <main className="mx-auto max-w-3xl space-y-10 px-5 pt-6 pb-24">
        <div className="space-y-3">
          <p className="text-[13px] font-medium text-[var(--accent-color)]">
            A job Hikiuke did on its own · shared by its owner
          </p>
          <h1 className="text-[30px] leading-tight tracking-tight">{run.title}</h1>
          <p className="flex flex-wrap gap-x-2 text-[14px] text-muted-foreground">
            <span className="font-medium text-foreground">{RUN_STATUS_LABEL[run.status]}</span>
            <span>
              · {run.routineName ? `Routine "${run.routineName}"` : SOURCE_LABEL[run.source]}
            </span>
            {run.startedAt && <span>· took {duration(run.startedAt, run.endedAt)}</span>}
            <span>· {run.steps} steps</span>
            <span>· model cost {formatCost(run.costMicros)}</span>
          </p>
        </div>

        <Section title="What it was asked">
          <div className="flex justify-end pl-12">
            <div className="msg-text max-w-[min(560px,100%)] rounded-[20px] rounded-br-md bg-bubble-out px-3.5 py-2 text-bubble-out-foreground shadow-bubble">
              <p className="whitespace-pre-wrap break-words">{run.asked}</p>
              {run.attached.length > 0 && (
                <p className="mt-1.5 flex items-center gap-1.5 text-[13px] text-white/80">
                  <Paperclip className="size-3.5" />
                  {run.attached.join(', ')} (not shared)
                </p>
              )}
            </div>
          </div>
        </Section>

        {frames.length > 0 && (
          <Section title="The recording">
            <div className="overflow-hidden rounded-[22px] bg-panel shadow-float">
              <RecordingPlayer
                runId={run.id}
                frames={frames}
                frameBase={`/api/r/${(await params).token}/frames`}
              />
            </div>
          </Section>
        )}

        {(run.summary || run.stopReason) && (
          <Section title="What it came back with">
            <div className="rounded-[22px] bg-panel p-5 shadow-float">
              {run.summary ? (
                <AgentText text={run.summary} />
              ) : (
                <p className="text-[15px]">Couldn't finish: {run.stopReason}</p>
              )}
              {results.length > 0 && (
                <ul className="mt-4 space-y-1.5 border-t border-border pt-3 text-[14px] text-muted-foreground">
                  {results.map((r) => (
                    <li key={r.id}>
                      {r.title}
                      {r.provider ? ` · ${r.provider}` : ''}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Section>
        )}

        {decisions.length > 0 && (
          <Section title="What it asked before acting">
            <ul className="space-y-2">
              {decisions.map((d) => (
                <li
                  key={d.id}
                  className="flex items-start gap-3 rounded-[18px] bg-panel px-4 py-3 shadow-float"
                >
                  <Stamp className="mt-0.5 size-4 shrink-0 text-[var(--accent-color)]" />
                  <div className="min-w-0 flex-1 text-[14px]">
                    <p className="break-words">{d.headline}</p>
                    {d.people.length > 0 && (
                      <p className="text-[13px] text-muted-foreground">To {d.people.join(', ')}</p>
                    )}
                  </div>
                  <span
                    className={cn(
                      'shrink-0 text-[13px] font-medium',
                      DECISION_TONE[d.status] ?? 'text-muted-foreground',
                    )}
                  >
                    {DECISION_LABEL[d.status]}
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        <Section title="Every step">
          <div className="rounded-[22px] bg-panel p-3 shadow-float">
            <RunTimeline events={events} summary={run.summary} />
          </div>
        </Section>

        <footer className="space-y-2 border-t border-border pt-6 text-[13px] leading-relaxed text-muted-foreground">
          <p>
            Shared read-only by the person this job was for. Email addresses, links and tokens in
            the text are masked; attached files and mail bodies aren't shared. This link stops
            working on {until}, or sooner if they turn it off. Times are UTC.
          </p>
          <p>
            Hikiuke is a personal agent you hand work to and walk away from: it asks before anything
            that matters, and every step is on the record.{' '}
            <Link href="/try" className="font-medium text-[var(--accent-color)] hover:underline">
              Try it, no sign-up
            </Link>
          </p>
        </footer>
      </main>
    </div>
  );
}
