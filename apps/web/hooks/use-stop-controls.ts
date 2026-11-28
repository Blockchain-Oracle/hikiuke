'use client';

import { queryKeys } from '@hikiuke/api-client/keys';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useUser } from '@/components/shell/user-context';
import { api } from '@/lib/web-api';

/** Stop everything and Resume, with the verified outcome said back in plain words (flows.md §4). */
export function useStopControls() {
  const user = useUser();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: queryKeys.all(user.id) });

  const stop = useMutation({
    mutationFn: api.stopEverything,
    onSuccess: (result) => {
      const routines =
        result.routinesPaused === 0
          ? 'No routines were set up to pause.'
          : result.routinesPaused === 1
            ? '1 routine paused.'
            : `${result.routinesPaused} routines paused.`;
      const runs =
        result.runsStopped === 0
          ? 'Nothing was running.'
          : `${result.runsStopped} ${result.runsStopped === 1 ? 'run' : 'runs'} stopped.`;
      const cancelled =
        result.approvalsCancelled > 0
          ? ` ${result.approvalsCancelled} waiting ${result.approvalsCancelled === 1 ? 'decision' : 'decisions'} cancelled.`
          : '';
      toast.success('Everything is stopped', {
        description: `${runs}${cancelled} ${routines} Nothing is pending.`,
      });
    },
    onError: (error) => toast.error("Couldn't stop everything", { description: error.message }),
    onSettled: refresh,
  });

  const resume = useMutation({
    mutationFn: api.resumeEverything,
    onSuccess: (result) => {
      toast.success('Resumed', {
        description:
          result.routinesResumed === 1
            ? '1 routine is watching again. Stopped runs stay stopped.'
            : result.routinesResumed > 1
              ? `${result.routinesResumed} routines are watching again. Stopped runs stay stopped.`
              : 'Your agent can start work again.',
      });
    },
    onError: (error) => toast.error("Couldn't resume", { description: error.message }),
    onSettled: refresh,
  });

  return { stop, resume };
}
