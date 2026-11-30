'use client';

import { queryKeys } from '@hikiuke/api-client/keys';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { useUser } from '@/components/shell/user-context';
import { useSettingsStack } from '../settings/settings-context';

interface Suggestion {
  routine: 'inbox' | 'digest' | 'pull-requests';
  title: string;
  evidence: string;
}

const DIGEST_TIME = '08:00';

async function turnOn(routine: Suggestion['routine']) {
  const request =
    routine === 'digest'
      ? { url: '/api/v1/routines', body: { template: 'daily_digest', time: DIGEST_TIME } }
      : { url: `/api/v1/routines/${routine}`, body: { enabled: true } };
  const response = await fetch(request.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request.body),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    throw new Error(body?.error?.message ?? 'It could not be turned on.');
  }
}

/** Routines the agent suggests from the inbox, each with its evidence and a one-tap Turn on (P2). */
export function SuggestionCards({ suggestions }: { suggestions: Suggestion[] }) {
  const user = useUser();
  const queryClient = useQueryClient();
  const settings = useSettingsStack();
  const [on, setOn] = useState<Set<string>>(new Set());
  const enable = useMutation({
    mutationFn: (s: Suggestion) => turnOn(s.routine),
    onSuccess: (_r, s) => {
      setOn((prev) => new Set(prev).add(s.routine));
      toast.success(`${s.title} is on`, { description: 'Its work will show up as threads.' });
      void queryClient.invalidateQueries({ queryKey: queryKeys.threads(user.id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.routines(user.id) });
    },
    onError: (error, s) =>
      toast.error(`Couldn't turn on ${s.title}`, {
        description: error.message,
        action:
          s.routine === 'pull-requests'
            ? { label: 'Connect GitHub', onClick: () => settings.openSettings('connections') }
            : undefined,
      }),
  });
  return (
    <ul className="mt-2.5 space-y-2">
      {suggestions.map((s) => (
        <li key={s.routine} className="rounded-2xl bg-foreground/[0.05] p-3">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-[14.5px] font-semibold">{s.title}</p>
              <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{s.evidence}</p>
            </div>
            {on.has(s.routine) ? (
              <span className="flex shrink-0 items-center gap-1 text-[13px] font-semibold text-done">
                <Check className="size-4" />
                On
              </span>
            ) : (
              <button
                type="button"
                disabled={enable.isPending}
                onClick={() => enable.mutate(s)}
                className="shrink-0 rounded-full bg-[var(--accent-color)] px-3 py-1.5 text-[13px] font-semibold text-white disabled:opacity-60"
              >
                Turn on
              </button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
