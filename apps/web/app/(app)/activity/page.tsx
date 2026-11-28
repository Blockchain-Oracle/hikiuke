import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { PageBody, PageHeader } from '@/components/page/page-header';
import { ActivityList } from '@/components/runs/activity-list';
import { getQueryClient } from '@/lib/query-client';
import { prefetchRuns } from '@/lib/server/prefetch';
import { requireSession } from '@/lib/session';

export const metadata: Metadata = { title: 'Activity' };

export default async function ActivityPage() {
  const session = await requireSession();
  const queryClient = getQueryClient();
  await prefetchRuns(queryClient, session.user.id);

  return (
    <PageBody wide>
      <PageHeader
        title="Activity"
        description="Everything your agent has done: what started it, how it went and what it cost."
      />
      <HydrationBoundary state={dehydrate(queryClient)}>
        <ActivityList />
      </HydrationBoundary>
    </PageBody>
  );
}
