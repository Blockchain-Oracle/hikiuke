import { RUN_STATUS_LABEL } from '@hikiuke/core/runs';
import { listRuns } from '@hikiuke/db/queries/runs';
import { Activity } from 'lucide-react';
import type { Metadata } from 'next';
import { EmptyState } from '@/components/page/empty-state';
import { PageBody, PageHeader } from '@/components/page/page-header';
import { requireSession } from '@/lib/session';

export const metadata: Metadata = { title: 'Activity' };

export default async function ActivityPage() {
  const session = await requireSession();
  const runs = await listRuns(session.user.id);

  return (
    <PageBody wide>
      <PageHeader
        title="Activity"
        description="Everything your agent has done: what started it, how it went and what it cost."
      />
      {runs.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="Nothing has run yet"
          body="Hand something over from Home and it shows up here straight away, live while it runs."
        />
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {runs.map((run) => (
            <li key={run.id} className="flex items-center justify-between gap-4 px-4 py-3">
              <span className="truncate text-[14px]">{run.triggerSummary}</span>
              <span className="shrink-0 text-[13px] text-muted-foreground">
                {RUN_STATUS_LABEL[run.status]}
              </span>
            </li>
          ))}
        </ul>
      )}
    </PageBody>
  );
}
