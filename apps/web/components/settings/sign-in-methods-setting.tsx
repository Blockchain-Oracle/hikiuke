'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { PROVIDER_NAME, ProviderLogo, type SignInProvider } from '@/components/auth/provider-logo';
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
import { authClient } from '@/lib/auth-client';

export interface SignInMethod {
  readonly provider: SignInProvider;
  /** Better Auth's account record id when this method is added, else null. */
  readonly accountId: string | null;
  readonly addedAt: string | null;
}

const ADDED_DATE = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/** Better Auth's refusals, in plain words with what to do next. */
function removeRefusal(code: string | undefined, fallback: string | undefined): string {
  if (code === 'SESSION_NOT_FRESH') {
    return 'Removing a sign-in method needs a recent sign-in. Sign out, sign back in, then try again.';
  }
  if (code === 'FAILED_TO_UNLINK_LAST_ACCOUNT') {
    return "It's your only way in, so it stays.";
  }
  return fallback ?? 'Try again in a moment.';
}

/**
 * Settings › Account: the ways into this account (Google, GitHub). Add opens the provider and comes
 * back here; Remove asks first. The last remaining method can't be removed, and says so.
 */
export function SignInMethodsSetting({
  methods,
  justAdded,
  onChanged,
}: {
  methods: readonly SignInMethod[];
  justAdded: SignInProvider | null;
  /** Called after a method is removed, so a client-side list can refetch. */
  onChanged?: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<SignInProvider | null>(null);
  const [confirming, setConfirming] = useState<SignInMethod | null>(null);
  const announced = useRef(false);
  const addedCount = methods.filter((m) => m.accountId).length;

  useEffect(() => {
    if (!justAdded || announced.current) return;
    announced.current = true;
    toast.success(`${PROVIDER_NAME[justAdded]} added`, {
      description: `You can sign in with ${PROVIDER_NAME[justAdded]} now.`,
    });
    router.replace('/settings');
  }, [justAdded, router]);

  async function add(provider: SignInProvider) {
    setBusy(provider);
    const result = await authClient.linkSocial({
      provider,
      callbackURL: `/settings?added=${provider}`,
    });
    if (result.error) {
      setBusy(null);
      toast.error(`Couldn't open ${PROVIDER_NAME[provider]}`, {
        description: result.error.message,
      });
    }
  }

  async function remove(method: SignInMethod) {
    if (!method.accountId) return;
    const name = PROVIDER_NAME[method.provider];
    setBusy(method.provider);
    const result = await authClient.unlinkAccount({ accountId: method.accountId });
    setBusy(null);
    if (result.error) {
      toast.error(`Couldn't remove ${name}`, {
        description: removeRefusal(result.error.code, result.error.message),
      });
      return;
    }
    toast(`${name} removed`, { description: 'You can add it back any time.' });
    router.refresh();
    onChanged?.();
  }

  return (
    <>
      <ul className="flex flex-col gap-2.5 sm:min-w-72">
        {methods.map((method) => {
          const name = PROVIDER_NAME[method.provider];
          const added = method.accountId !== null;
          const onlyWayIn = added && addedCount === 1;
          return (
            <li key={method.provider} className="flex items-center gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-background">
                <ProviderLogo provider={method.provider} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium">{name}</p>
                <p className="text-[12px] text-muted-foreground">
                  {added && method.addedAt
                    ? `Added ${ADDED_DATE.format(new Date(method.addedAt))}`
                    : 'Not added'}
                </p>
              </div>
              {!added && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy !== null}
                  onClick={() => add(method.provider)}
                >
                  {busy === method.provider ? 'Opening…' : 'Add'}
                </Button>
              )}
              {added && onlyWayIn && (
                <span className="text-[12px] text-text-3">Your only way in</span>
              )}
              {added && !onlyWayIn && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy !== null}
                  onClick={() => setConfirming(method)}
                >
                  {busy === method.provider ? 'Removing…' : 'Remove'}
                </Button>
              )}
            </li>
          );
        })}
      </ul>

      <AlertDialog
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open) setConfirming(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remove {confirming ? PROVIDER_NAME[confirming.provider] : ''} sign-in?
            </AlertDialogTitle>
            <AlertDialogDescription>
              You won't be able to sign in with it until you add it back. Your runs, routines and
              connections stay as they are.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              variant="danger"
              onClick={() => {
                if (confirming) void remove(confirming);
                setConfirming(null);
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
