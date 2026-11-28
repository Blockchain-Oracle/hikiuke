'use client';

import { queryKeys } from '@hikiuke/api-client/keys';
import type { ConnectionView } from '@hikiuke/api-client/types';
import { type AccountProvider, PROVIDER_NAME, PROVIDER_PURPOSE } from '@hikiuke/core/providers';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { Search } from 'lucide-react';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { Section } from '@/components/page/section';
import { useUser } from '@/components/shell/user-context';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/web-api';
import { InboxRoutineSwitch } from './inbox-routine-switch';

interface ProviderCard {
  provider: AccountProvider;
  logo: string;
  /** Null when it can be connected now; otherwise why not yet. */
  notYet: string | null;
}

const CARDS: readonly ProviderCard[] = [
  { provider: 'gmail', logo: '/logos/gmail.svg', notYet: null },
  { provider: 'googlecalendar', logo: '/logos/googlecalendar.svg', notYet: null },
  { provider: 'googledrive', logo: '/logos/googledrive.svg', notYet: 'Arrives with routines' },
  { provider: 'slack', logo: '/logos/slack.svg', notYet: 'Arrives with routines' },
  { provider: 'github', logo: '/logos/github-light.svg', notYet: 'Arrives with code review' },
];

const CALLBACK_ERRORS: Record<string, string> = {
  declined: 'The consent screen was closed or declined, so nothing was connected.',
  not_active: "The account didn't finish connecting. Try again.",
  unknown_attempt: "That sign-in didn't start here, so I ignored it.",
  missing: 'The provider sent nothing back. Try again.',
};

function useCallbackToast() {
  const params = useSearchParams();
  const router = useRouter();
  useEffect(() => {
    const connected = params.get('connected') as AccountProvider | null;
    const error = params.get('error');
    if (!connected && !error) return;
    if (connected)
      toast.success(`${PROVIDER_NAME[connected] ?? 'Account'} connected`, {
        description: 'Your agent can use it from now on.',
      });
    if (error)
      toast.error("Couldn't connect", { description: CALLBACK_ERRORS[error] ?? 'Try again.' });
    router.replace('/connections');
  }, [params, router]);
}

function ProviderRow({
  card,
  connection,
}: {
  card: ProviderCard;
  connection: ConnectionView | undefined;
}) {
  const user = useUser();
  const queryClient = useQueryClient();
  const connect = useMutation({
    mutationFn: () => api.connect(card.provider),
    // The provider's own consent screen; it sends you back here.
    onSuccess: ({ redirectUrl }) => window.location.assign(redirectUrl),
    onError: (error) => toast.error("Couldn't start connecting", { description: error.message }),
  });
  const disconnect = useMutation({
    mutationFn: (id: string) => api.disconnect(id),
    onSuccess: () =>
      toast(`${PROVIDER_NAME[card.provider]} disconnected`, {
        description: 'Access was revoked at the provider.',
      }),
    onError: (error) => toast.error("Couldn't disconnect", { description: error.message }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.connections(user.id) }),
  });
  const active = connection?.status === 'active';

  return (
    <li className="space-y-3 px-4 py-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background">
            <Image
              src={card.logo}
              alt=""
              width={18}
              height={18}
              className={cn(card.provider === 'github' && 'dark:invert')}
            />
          </span>
          <div className="min-w-0">
            <p className="text-[14px] font-medium">
              {PROVIDER_NAME[card.provider]}
              {active && (
                <span className="ml-2 rounded-full bg-done/12 px-2 py-0.5 text-[11px] font-medium text-done">
                  Connected
                </span>
              )}
            </p>
            <p className="text-[13px] text-muted-foreground">
              {active ? `As ${connection.accountLabel ?? 'your account'}. ` : ''}
              {PROVIDER_PURPOSE[card.provider]}
            </p>
          </div>
        </div>
        <div className="shrink-0 sm:pl-3">
          {active ? (
            <Button
              variant="outline"
              size="sm"
              disabled={disconnect.isPending}
              onClick={() => disconnect.mutate(connection.id)}
            >
              {disconnect.isPending ? 'Disconnecting…' : 'Disconnect'}
            </Button>
          ) : card.notYet ? (
            <span className="text-[12px] text-text-3">{card.notYet}</span>
          ) : (
            <Button size="sm" disabled={connect.isPending} onClick={() => connect.mutate()}>
              {connect.isPending
                ? 'Opening the sign-in…'
                : `Connect ${PROVIDER_NAME[card.provider]}`}
            </Button>
          )}
        </div>
      </div>
      {active && card.provider === 'gmail' && <InboxRoutineSwitch />}
    </li>
  );
}

/** Connections: your accounts (you connect them) and what Hikiuke provides (nothing to set up). */
export function ConnectionsView() {
  const user = useUser();
  useCallbackToast();
  const { data } = useQuery({ queryKey: queryKeys.connections(user.id), queryFn: api.connections });
  const byProvider = new Map(
    (data?.connections ?? []).filter((c) => c.status === 'active').map((c) => [c.provider, c]),
  );

  return (
    <div className="space-y-8">
      <Section title="Your accounts">
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {CARDS.map((card) => (
            <ProviderRow
              key={card.provider}
              card={card}
              connection={byProvider.get(card.provider)}
            />
          ))}
        </ul>
      </Section>
      <Section title="Provided by Hikiuke">
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          <li className="flex items-start gap-3 px-4 py-4">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background">
              <Search className="size-4 text-muted-foreground" />
            </span>
            <div>
              <p className="text-[14px] font-medium">
                Web search and reading
                <span className="ml-2 rounded-full bg-done/12 px-2 py-0.5 text-[11px] font-medium text-done">
                  On
                </span>
              </p>
              <p className="text-[13px] text-muted-foreground">
                Searched with Keenable. Nothing to connect; every page it reads is screened for
                hidden instructions.
              </p>
            </div>
          </li>
        </ul>
      </Section>
    </div>
  );
}
