'use client';

import { queryKeys } from '@hikiuke/api-client/keys';
import { useQuery } from '@tanstack/react-query';
import { useUser } from '@/components/shell/user-context';
import { api } from '@/lib/web-api';

/** Header pulse pill and Needs you badge. Live events refresh it; focus is the fallback. */
export function useSummary() {
  const user = useUser();
  return useQuery({
    queryKey: queryKeys.summary(user.id),
    queryFn: api.summary,
    refetchOnWindowFocus: true,
  });
}
