'use client';

import { queryKeys } from '@hikiuke/api-client/keys';
import type { ConnectionView } from '@hikiuke/api-client/types';
import { type AccountProvider, PROVIDER_NAME, PROVIDER_PURPOSE } from '@hikiuke/core/providers';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { Search } from 'lucide-react';
import type { Route } from 'next';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Section } from '@/components/page/section';
import { useUser } from '@/components/shell/user-context';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/web-api';
import { GitHubRoutineSwitch } from './github-routine-switch';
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
  { provider: 'googledrive', logo: '/logos/googledrive.svg', notYet: null },
  { provider: 'slack', logo: '/logos/slack.svg', notYet: null },
  { provider: 'github', logo: '/logos/github-light.svg', notYet: null },
];

const CALLBACK_ERRORS: Record<string, string> = {
  declined: 'The consent screen was closed or declined, so nothing was connected.',
  not_active: "The account didn't finish connecting. Try again.",
  unknown_attempt: "That sign-in didn't start here, so I ignored it.",
  missing: 'The provider sent nothing back. Try again.',
};

const GITHUB_SETUP: Record<string, string> = {
  request: 'GitHub sent your request to an organisation owner. It connects once they approve it.',
};

/** Back from GitHub's install page: the server confirms the install is this owner's, then saves it. */
function useGitHubInstallReturn() {
  const params = useSearchParams();
  const router = useRouter();
  const user = useUser();
  const queryClient = useQueryClient();
  const handled = useRef(false);
  useEffect(() => {
    const installationId = params.get('installation_id');
    const state = params.get('state');
    const setupAction = params.get('setup_action') ?? '';
    if (handled.current || (!installationId && !GITHUB_SETUP[setupAction])) return;
    handled.current = true;
    router.replace(window.location.pathname as Route);
    if (GITHUB_SETUP[setupAction]) {
      toast(GITHUB_SETUP[setupAction]);
      return;
    }
    if (!installationId || !state) {
      // A change made on GitHub's own settings page (repositories added or removed).
      void queryClient.invalidateQueries({ queryKey: queryKeys.connections(user.id) });
      return;
    }
    api
      .confirmGitHubInstall(installationId, state)
      .then(({ account }) =>
        toast.success('GitHub connected', {
          description: `As ${account}. I can see the repositories you chose there.`,
        }),
      )
      .catch((error: Error) =>
        toast.error("Couldn't connect GitHub", { description: error.message }),
      )
      .finally(() => queryClient.invalidateQueries({ queryKey: queryKeys.connections(user.id) }));
  }, [params, router, queryClient, user.id]);
}

function useCallbackToast() {
  const params = useSearchParams();
  const router = useRouter();
  useEffect(() => {
    const connected = params.get('connected') as AccountProvider | null;
    const error = params.get('error');
    const waiting = Number(params.get('waiting') ?? 0);
    if (!connected && !error) return;
    if (connected && waiting > 0)
      toast.success(`${PROVIDER_NAME[connected] ?? 'Account'} connected`, {
        description: `${waiting === 1 ? '1 routine was' : `${waiting} routines were`} paused while it was disconnected. Resume ${waiting === 1 ? 'it' : 'them'} in Routines.`,
        action: { label: 'Open Routines', onClick: () => router.push('/home?settings=routines') },
        duration: 15_000,
      });
    else if (connected)
      toast.success(`${PROVIDER_NAME[connected] ?? 'Account'} connected`, {
        description: 'Your agent can use it from now on.',
      });
    if (error)
      toast.error("Couldn't connect", { description: CALLBACK_ERRORS[error] ?? 'Try again.' });
    router.replace(window.location.pathname as Route);
  }, [params, router]);
}

function ProviderRow({
  card,
  connection,
  loading,
}: {
  card: ProviderCard;
  connection: ConnectionView | undefined;
  /** Until the accounts load, no row may claim to be disconnected. */
  loading: boolean;
}) {
  const user = useUser();
  const queryClient = useQueryClient();
  const connect = useMutation({
    mutationFn: () => api.connect(card.provider),
    // The provider's own consent screen; it sends you back here.
    onSuccess: ({ redirectUrl }) => window.location.assign(redirectUrl),
    onError: (error) => toast.error("Couldn't start connecting", { description: error.message }),
  });
  const [confirming, setConfirming] = useState(false);
  const disconnect = useMutation({
    mutationFn: (id: string) => api.disconnect(id),
    onSuccess: ({ paused }) =>
      toast(`${PROVIDER_NAME[card.provider]} disconnected`, {
        description: paused.length
          ? `Access was revoked. Paused until you reconnect: ${paused.map((r) => r.name).join(', ')}.`
          : 'Access was revoked at the provider.',
      }),
    onError: (error) => toast.error("Couldn't disconnect", { description: error.message }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.connections(user.id) }),
  });
  const active = connection?.status === 'active';
  const expired = connection?.status === 'expired';
  const usedBy = connection?.usedBy ?? [];

  return (
    <li className="space-y-3 px-3.5 py-3.5">
      <div className="flex flex-col gap-2.5">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white ring-1 ring-black/5 dark:bg-[#2b2b30]">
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
              {expired && (
                <span className="ml-2 rounded-full bg-needs-you/12 px-2 py-0.5 text-[11px] font-medium text-needs-you">
                  Needs reconnecting
                </span>
              )}
            </p>
            <p className="text-[13px] text-muted-foreground">
              {active ? `As ${connection.accountLabel ?? 'your account'}. ` : ''}
              {expired
                ? `${PROVIDER_NAME[card.provider]} stopped letting me in${connection.accountLabel ? ` as ${connection.accountLabel}` : ''}. Reconnect and I pick up where I left off.`
                : PROVIDER_PURPOSE[card.provider]}
            </p>
            {active && connection.manageUrl && (
              <a
                href={connection.manageUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-1 inline-block text-[12px] text-muted-foreground underline underline-offset-2 hover:text-foreground"
              >
                Choose repositories on GitHub
              </a>
            )}
            {active && usedBy.length > 0 && (
              <p className="mt-1 text-[12px] text-text-3">
                Used by {usedBy.map((r) => r.name).join(', ')}
              </p>
            )}
          </div>
        </div>
        <div className="pl-12">
          {loading && !card.notYet ? (
            <Skeleton className="h-8 w-28 rounded-md" aria-label="Loading" />
          ) : active ? (
            <Button
              variant="outline"
              size="sm"
              className="rounded-full"
              disabled={disconnect.isPending}
              onClick={() => setConfirming(true)}
            >
              {disconnect.isPending ? 'Disconnecting…' : 'Disconnect'}
            </Button>
          ) : expired ? (
            <Button
              size="sm"
              className="rounded-full"
              disabled={connect.isPending}
              onClick={() => connect.mutate()}
            >
              {connect.isPending ? 'Opening the sign-in…' : 'Reconnect'}
            </Button>
          ) : card.notYet ? (
            <span className="text-[12px] text-text-3">{card.notYet}</span>
          ) : (
            <Button
              size="sm"
              className="rounded-full"
              disabled={connect.isPending}
              onClick={() => connect.mutate()}
            >
              {connect.isPending ? 'Opening the sign-in…' : 'Connect'}
            </Button>
          )}
        </div>
      </div>
      {active && card.provider === 'gmail' && <InboxRoutineSwitch />}
      {active && card.provider === 'github' && (
        <>
          <GitHubRoutineSwitch path="pull-requests" />
          <GitHubRoutineSwitch path="failed-builds" />
        </>
      )}
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disconnect {PROVIDER_NAME[card.provider]}?</AlertDialogTitle>
            <AlertDialogDescription>
              Access is revoked at the provider.{' '}
              {usedBy.length > 0
                ? `These pause until you reconnect: ${usedBy.map((r) => r.name).join(', ')}. `
                : ''}
              Your runs and their trails stay.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it connected</AlertDialogCancel>
            <AlertDialogAction
              variant="danger"
              onClick={() => {
                if (connection) disconnect.mutate(connection.id);
                setConfirming(false);
              }}
            >
              Disconnect
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}

/** Connections: your accounts (you connect them) and what Hikiuke provides (nothing to set up). */
export function ConnectionsView() {
  const user = useUser();
  useCallbackToast();
  useGitHubInstallReturn();
  const { data } = useQuery({ queryKey: queryKeys.connections(user.id), queryFn: api.connections });
  const byProvider = new Map<AccountProvider, ConnectionView>();
  for (const status of ['expired', 'active'] as const) {
    for (const c of data?.connections ?? []) if (c.status === status) byProvider.set(c.provider, c);
  }

  return (
    <div className="space-y-6">
      <Section title="Your accounts">
        <ul className="divide-y divide-border overflow-hidden rounded-2xl bg-panel-raised">
          {CARDS.map((card) => (
            <ProviderRow
              key={card.provider}
              card={card}
              connection={byProvider.get(card.provider)}
              loading={!data}
            />
          ))}
        </ul>
      </Section>
      <Section title="Provided by Hikiuke">
        <ul className="divide-y divide-border overflow-hidden rounded-2xl bg-panel-raised">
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
