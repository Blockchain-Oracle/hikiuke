/** A thread page's first paint: the thread prefetched on the server, the screen on the client. */

import 'server-only';

import { queryKeys } from '@hikiuke/api-client/keys';
import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import { Suspense } from 'react';
import { ThreadScreen } from '@/components/messenger/thread/thread-screen';
import { getQueryClient } from '@/lib/query-client';
import { loadThreadDetail } from './threads.ts';

export async function ThreadPage({ userId, threadId }: { userId: string; threadId: string }) {
  const queryClient = getQueryClient();
  const detail = await loadThreadDetail(userId, threadId);
  // Round-trip through JSON so the cache holds exactly what the API would return.
  if (detail) {
    queryClient.setQueryData(
      queryKeys.thread(userId, threadId),
      JSON.parse(JSON.stringify(detail)),
    );
  }
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <Suspense>
        <ThreadScreen threadId={threadId} />
      </Suspense>
    </HydrationBoundary>
  );
}
