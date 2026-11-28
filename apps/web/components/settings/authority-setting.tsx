'use client';

import { queryKeys } from '@hikiuke/api-client/keys';
import type { ActionKind, AuthorityLevel } from '@hikiuke/core/actions';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { toast } from 'sonner';
import { useUser } from '@/components/shell/user-context';
import { api } from '@/lib/web-api';

interface Choice {
  readonly level: AuthorityLevel;
  readonly label: string;
}

/**
 * A segmented choice for one kind of action. The server enforces it, and the locked floor
 * (payments, bookings, deletions, new recipients) applies whatever is chosen here.
 */
export function AuthoritySetting({
  kind,
  choices,
}: {
  kind: ActionKind;
  choices: readonly Choice[];
}) {
  const user = useUser();
  const queryClient = useQueryClient();
  const key = queryKeys.authority(user.id);
  const { data } = useQuery({ queryKey: key, queryFn: api.authority });
  const current = data?.authority[kind];
  const save = useMutation({
    mutationFn: (level: AuthorityLevel) => api.setAuthority(kind, level),
    onSuccess: (result) => {
      queryClient.setQueryData(key, result);
      toast('Saved', { description: 'Your agent follows this from its next step.' });
    },
    onError: (error) => toast.error("Couldn't save it", { description: error.message }),
  });

  return (
    <fieldset className="inline-flex rounded-lg border border-border bg-background p-0.5">
      <legend className="sr-only">Authority</legend>
      {choices.map((choice) => {
        const active = current === choice.level;
        return (
          <button
            key={choice.level}
            type="button"
            aria-pressed={active}
            disabled={!data || save.isPending}
            onClick={() => save.mutate(choice.level)}
            className={cn(
              'rounded-md px-2.5 py-1 text-[12.5px] transition-colors',
              active
                ? 'bg-secondary font-medium text-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {choice.label}
          </button>
        );
      })}
    </fieldset>
  );
}
