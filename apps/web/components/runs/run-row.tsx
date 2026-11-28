import type { RunListItem } from '@hikiuke/api-client/types';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { formatCost, timeAgo } from '@/lib/format';
import { RunStatusBadge } from './run-status';

/** One run in a list: what started it, how it stands, when, and what it cost. Opens the run. */
export function RunRow({ run }: { run: RunListItem }) {
  return (
    <li>
      <Link
        href={`/runs/${run.id}`}
        className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-secondary/50"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px]">{run.triggerSummary}</p>
          <p className="mt-0.5 text-[12px] text-text-3">
            {timeAgo(run.createdAt)}
            <span className="font-mono"> · {formatCost(run.costMicros)}</span>
          </p>
        </div>
        <RunStatusBadge status={run.status} />
        <ChevronRight className="size-4 shrink-0 text-text-4 transition-colors group-hover:text-muted-foreground" />
      </Link>
    </li>
  );
}
