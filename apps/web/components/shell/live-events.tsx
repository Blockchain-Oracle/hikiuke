'use client';

import { queryKeys } from '@hikiuke/api-client/keys';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useUser } from './user-context';

interface RunNotice {
  runId: string;
  seq: number;
}

/**
 * Keeps every screen live: each committed run step arrives on /api/v1/events and refreshes what
 * shows it (the run, Activity, Needs you, the pulse pill). No polling. After a reconnect everything
 * is refetched, so nothing missed while offline stays stale.
 */
export function LiveEvents() {
  const user = useUser();
  const queryClient = useQueryClient();

  useEffect(() => {
    const source = new EventSource('/api/v1/events');
    source.addEventListener('run', (event) => {
      const notice = JSON.parse((event as MessageEvent<string>).data) as RunNotice;
      void queryClient.invalidateQueries({ queryKey: queryKeys.run(user.id, notice.runId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.summary(user.id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.needsYou(user.id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.runs(user.id) });
      // The messenger: the list and whichever thread is open. The Today rail refreshes on its own
      // minute, because it reads the calendar and shouldn't do that on every step.
      void queryClient.invalidateQueries({ queryKey: queryKeys.threads(user.id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.threadPrefix(user.id) });
    });
    let reconnecting = false;
    source.onopen = () => {
      if (reconnecting) void queryClient.invalidateQueries({ queryKey: queryKeys.all(user.id) });
      reconnecting = true;
    };
    return () => source.close();
  }, [queryClient, user.id]);

  return null;
}
