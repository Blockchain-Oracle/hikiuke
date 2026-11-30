'use client';

import { Download, Hourglass } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { SocialSignIn } from '@/components/auth/social-sign-in';
import { useUser } from '@/components/shell/user-context';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const MS_PER_HOUR = 3_600_000;
const MS_PER_MINUTE = 60_000;
const TICK_MS = 60_000;

function timeLeft(endsAt: string, now: number): string {
  const ms = new Date(endsAt).getTime() - now;
  if (ms <= 0) return 'ending now';
  if (ms >= MS_PER_HOUR) return `${Math.floor(ms / MS_PER_HOUR)} h left`;
  return `${Math.max(1, Math.floor(ms / MS_PER_MINUTE))} min left`;
}

/** "Keep this workspace": sign in with Google or GitHub and everything made here stays. */
export function KeepDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const user = useUser();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-[22px]">Keep this workspace</DialogTitle>
          <DialogDescription className="text-[15px] leading-relaxed">
            Sign in and everything here becomes yours for good: your threads, routines and
            recordings. It stops ending, and you can sign in from your phone and other computers.
            Accounts you connected during the trial ask to be reconnected once.
          </DialogDescription>
        </DialogHeader>
        <SocialSignIn providers={user.signInProviders} callbackURL="/home?kept=1" />
        <a
          href="/api/v1/me/export"
          className="inline-flex items-center justify-center gap-2 text-[14px] font-medium text-muted-foreground hover:text-foreground"
        >
          <Download className="size-4" />
          Or download what's here
        </a>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The trial's pill (messenger.md §8): how long is left, and Keep it. Shown only on a trial;
 * after keeping, a word that it worked.
 */
export function TrialPill() {
  const user = useUser();
  const params = useSearchParams();
  const [now, setNow] = useState(() => Date.now());
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (params.get('kept') === '1') {
      toast.success('Kept. This workspace is yours.', {
        description: 'Everything you made on the trial is here, and it no longer ends.',
      });
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, [params]);

  if (!user.trialEndsAt) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mx-3 mb-2 flex items-center gap-2 rounded-2xl bg-[var(--accent-color)]/12 px-3 py-2 text-left text-[13.5px] transition-colors hover:bg-[var(--accent-color)]/18"
      >
        <Hourglass className="size-4 shrink-0 text-[var(--accent-color)]" />
        <span className="min-w-0 flex-1">
          <span className="font-semibold">Trial</span>
          <span className="text-muted-foreground"> · {timeLeft(user.trialEndsAt, now)}</span>
        </span>
        <span className="font-semibold text-[var(--accent-color)]">Keep it</span>
      </button>
      <KeepDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
