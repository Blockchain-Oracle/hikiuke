import { queryKeys } from '@hikiuke/api-client/keys';
import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { RunView } from '@/components/runs/run-view';
import { getQueryClient } from '@/lib/query-client';
import { loadRunDetail } from '@/lib/server/run-detail';
import { requireSession } from '@/lib/session';

export const metadata: Metadata = { title: 'Run' };

export default async function RunPage({ params }: PageProps<'/runs/[runId]'>) {
  const { runId } = await params;
  const session = await requireSession();
  const queryClient = getQueryClient();
  const detail = await loadRunDetail(session.user.id, runId);
  // JSON round-trip so the first paint has exactly the API's shape (dates as strings).
  if (detail)
    queryClient.setQueryData(
      queryKeys.run(session.user.id, runId),
      JSON.parse(JSON.stringify(detail)),
    );
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <RunView runId={runId} />
    </HydrationBoundary>
  );
}
