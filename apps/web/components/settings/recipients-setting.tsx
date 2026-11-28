'use client';

import { queryKeys } from '@hikiuke/api-client/keys';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { useUser } from '@/components/shell/user-context';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/web-api';

/**
 * Allowed recipients: besides the people already in a thread, the only addresses (or @domains)
 * your agent may ever write to. Enforced on the server; anything else is blocked, not asked.
 */
export function RecipientsSetting() {
  const user = useUser();
  const queryClient = useQueryClient();
  const [address, setAddress] = useState('');
  const key = queryKeys.recipients(user.id);
  const { data } = useQuery({ queryKey: key, queryFn: api.allowedRecipients });
  const onSuccess = (result: { addresses: string[] }) => queryClient.setQueryData(key, result);

  const add = useMutation({
    mutationFn: () => api.addAllowedRecipient(address),
    onSuccess: (result) => {
      onSuccess(result);
      setAddress('');
    },
    onError: (error) => toast.error("Couldn't add it", { description: error.message }),
  });
  const remove = useMutation({
    mutationFn: (value: string) => api.removeAllowedRecipient(value),
    onSuccess,
    onError: (error) => toast.error("Couldn't remove it", { description: error.message }),
  });
  const addresses = data?.addresses ?? [];

  return (
    <div className="space-y-3 px-4 py-4">
      <div className="space-y-0.5">
        <p className="text-[14px] font-medium">Allowed recipients</p>
        <p className="text-[13px] text-muted-foreground">
          Replies only ever go to people already in the conversation, plus these. Anyone else is
          blocked outright, even if an email asks for it.
        </p>
      </div>
      {addresses.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {addresses.map((value) => (
            <li
              key={value}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-background py-0.5 pr-1 pl-2.5 font-mono text-[12px]"
            >
              {value}
              <button
                type="button"
                aria-label={`Remove ${value}`}
                className="rounded-full p-0.5 text-text-3 hover:bg-secondary hover:text-foreground"
                onClick={() => remove.mutate(value)}
              >
                <X className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (address.trim()) add.mutate();
        }}
      >
        <input
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          placeholder="dana@example.com or @example.com"
          aria-label="Address or domain to allow"
          className="h-9 min-w-0 flex-1 rounded-md border border-border bg-background px-3 font-mono text-[13px] outline-none focus:border-edge-strong"
        />
        <Button
          type="submit"
          variant="outline"
          size="sm"
          className="h-9"
          disabled={add.isPending || !address.trim()}
        >
          Allow
        </Button>
      </form>
    </div>
  );
}
