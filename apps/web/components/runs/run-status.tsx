import { RUN_STATUS_LABEL, type RunStatus } from '@hikiuke/core/runs';
import { cn } from 'cn';

/** Colour by meaning (look.md): blue working, amber needs you, green done, red failed or stopping. */
const TONE: Record<RunStatus, string> = {
  queued: 'bg-running/10 text-running',
  running: 'bg-running/10 text-running',
  waiting_on_you: 'bg-needs-you/12 text-needs-you',
  stopping: 'bg-failed/10 text-failed',
  stopped: 'bg-secondary text-muted-foreground',
  succeeded: 'bg-done/12 text-done',
  partly_done: 'bg-needs-you/12 text-needs-you',
  failed: 'bg-failed/10 text-failed',
  unknown: 'bg-needs-you/12 text-needs-you',
};

const LIVE: readonly RunStatus[] = ['queued', 'running'];

export function RunStatusBadge({ status, className }: { status: RunStatus; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium',
        TONE[status],
        className,
      )}
    >
      <span className="relative flex size-1.5">
        {LIVE.includes(status) && (
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-current opacity-50" />
        )}
        <span className="relative inline-flex size-1.5 rounded-full bg-current" />
      </span>
      {RUN_STATUS_LABEL[status]}
    </span>
  );
}
