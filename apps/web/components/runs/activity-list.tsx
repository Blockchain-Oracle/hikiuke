'use client';

import { Activity } from 'lucide-react';
import { EmptyState } from '@/components/page/empty-state';
import { useRuns } from '@/hooks/use-run';
import { RunRow } from './run-row';

/** Activity: every run, newest first, live. */
export function ActivityList() {
  const { data } = useRuns();
  const runs = data?.runs ?? [];
  if (runs.length === 0) {
    return (
      <EmptyState
        icon={Activity}
        title="Nothing has run yet"
        body="Hand something over from Home and it shows up here straight away, live while it runs."
      />
    );
  }
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
      {runs.map((run) => (
        <RunRow key={run.id} run={run} />
      ))}
    </ul>
  );
}
