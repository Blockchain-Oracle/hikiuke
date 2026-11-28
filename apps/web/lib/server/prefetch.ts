/** First-paint data for client screens, in exactly the API's JSON shape (dates as strings). */

import 'server-only';

import { queryKeys } from '@hikiuke/api-client/keys';
import { listRuns } from '@hikiuke/db/queries/runs';
import type { QueryClient } from '@tanstack/react-query';

const asJson = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export async function prefetchRuns(queryClient: QueryClient, userId: string) {
  queryClient.setQueryData(queryKeys.runs(userId), asJson({ runs: await listRuns(userId) }));
}
