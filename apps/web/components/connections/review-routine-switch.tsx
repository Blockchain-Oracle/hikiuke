'use client';

import { queryKeys } from '@hikiuke/api-client/keys';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useUser } from '@/components/shell/user-context';
import { Switch } from '@/components/ui/switch';
import { api } from '@/lib/web-api';

/**
 * "Review pull requests": every new or updated pull request in the repositories chosen on GitHub
 * gets its tests run in a sandbox and one review. Posting follows Settings (ask first by default).
 */
export function ReviewRoutineSwitch() {
  const user = useUser();
  const queryClient = useQueryClient();
  const key = queryKeys.reviewRoutine(user.id);
  const { data } = useQuery({ queryKey: key, queryFn: api.reviewRoutine });
  const toggle = useMutation({
    mutationFn: (enabled: boolean) => api.setReviewRoutine(enabled),
    onSuccess: (result) => {
      queryClient.setQueryData(key, { enabled: result.enabled, exists: result.enabled });
      toast(result.enabled ? 'Reviewing pull requests' : 'Stopped reviewing pull requests', {
        description: result.enabled
          ? 'Open or update a pull request and I test it in a sandbox, then ask you before posting.'
          : 'New pull requests no longer start reviews. Nothing else changed.',
      });
    },
    onError: (error) => toast.error("Couldn't change it", { description: error.message }),
  });

  return (
    <div className="flex items-start gap-3 rounded-lg border border-border bg-background px-3 py-2.5">
      <Switch
        id="review-routine"
        aria-describedby="review-routine-hint"
        checked={data?.enabled ?? false}
        disabled={!data || toggle.isPending}
        onCheckedChange={(checked) => toggle.mutate(checked)}
        className="mt-0.5"
      />
      <div className="space-y-0.5">
        <label htmlFor="review-routine" className="block cursor-pointer text-[13px] font-medium">
          Review pull requests
        </label>
        <p id="review-routine-hint" className="text-[12.5px] text-muted-foreground">
          Each new or updated pull request: I run its tests in a Solari sandbox, map what it touches
          with Graphify and write one review. I post only after you approve.
        </p>
      </div>
    </div>
  );
}
