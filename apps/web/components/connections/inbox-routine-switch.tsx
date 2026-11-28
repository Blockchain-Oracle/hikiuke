'use client';

import { queryKeys } from '@hikiuke/api-client/keys';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useUser } from '@/components/shell/user-context';
import { Switch } from '@/components/ui/switch';
import { api } from '@/lib/web-api';

/**
 * "Look after new mail": each new email in the inbox starts a job while you're away. Replies
 * still ask you first; newsletters and receipts are left alone.
 */
export function InboxRoutineSwitch() {
  const user = useUser();
  const queryClient = useQueryClient();
  const key = queryKeys.inboxRoutine(user.id);
  const { data } = useQuery({ queryKey: key, queryFn: api.inboxRoutine });
  const toggle = useMutation({
    mutationFn: (enabled: boolean) => api.setInboxRoutine(enabled),
    onSuccess: (result) => {
      queryClient.setQueryData(key, { enabled: result.enabled, exists: result.enabled });
      toast(result.enabled ? 'Looking after new mail' : 'Stopped watching your inbox', {
        description: result.enabled
          ? result.delivery === 'poll'
            ? 'New emails are checked every few minutes. Replies always ask you first.'
            : 'New emails reach me within seconds. Replies always ask you first.'
          : 'New emails no longer start jobs. Nothing else changed.',
      });
    },
    onError: (error) => toast.error("Couldn't change it", { description: error.message }),
  });

  return (
    <div className="flex items-start gap-3 rounded-lg border border-border bg-background px-3 py-2.5">
      <Switch
        id="inbox-routine"
        aria-describedby="inbox-routine-hint"
        checked={data?.enabled ?? false}
        disabled={!data || toggle.isPending}
        onCheckedChange={(checked) => toggle.mutate(checked)}
        className="mt-0.5"
      />
      <div className="space-y-0.5">
        <label htmlFor="inbox-routine" className="block cursor-pointer text-[13px] font-medium">
          Look after new mail
        </label>
        <p id="inbox-routine-hint" className="text-[12.5px] text-muted-foreground">
          Each new email starts a job while you're away. I reply only after you approve, and leave
          newsletters and receipts alone.
        </p>
      </div>
    </div>
  );
}
