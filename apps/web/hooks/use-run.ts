'use client';

import { queryKeys } from '@hikiuke/api-client/keys';
import { useQuery } from '@tanstack/react-query';
import { useUser } from '@/components/shell/user-context';
import { api } from '@/lib/web-api';

/** One run with its trail, approvals, questions and results. Live events keep it fresh. */
export function useRun(runId: string) {
  const user = useUser();
  return useQuery({ queryKey: queryKeys.run(user.id, runId), queryFn: () => api.run(runId) });
}

export function useRuns() {
  const user = useUser();
  return useQuery({ queryKey: queryKeys.runs(user.id), queryFn: api.runs });
}

export function useNeedsYou() {
  const user = useUser();
  return useQuery({ queryKey: queryKeys.needsYou(user.id), queryFn: api.needsYou });
}
