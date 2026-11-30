'use client';

import { useMutation } from '@tanstack/react-query';
import { cn } from 'cn';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Mark } from '@/components/brand/mark';
import { AlertsSetting } from '@/components/settings/alerts-setting';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/web-api';
import { AuthorityStep } from './authority-step';
import { ConnectStep } from './connect-step';
import { EnableStep } from './enable-step';
import { PickStep } from './pick-step';
import {
  isPickId,
  PICK_BY_ID,
  type PickId,
  PROVIDER_INFO,
  providersFor,
  type RoutinePick,
  type WelcomeProvider,
} from './welcome-picks';
import { WELCOME_STEPS, type WelcomeStep } from './welcome-steps';

export interface WelcomeInitial {
  readonly step: WelcomeStep;
  /** Provider → the account's own address, for accounts already connected. */
  readonly connected: Partial<Record<WelcomeProvider, string>>;
  readonly routinesOn: Record<RoutinePick, boolean>;
  /** What Google's consent page sent back, if we just returned from it. */
  readonly returned: { readonly provider: string | null; readonly error: string | null };
}

/** Survives the trip to Google's consent page and back. */
const PICKS_KEY = 'hikiuke:welcome-picks';

const COPY: Record<WelcomeStep, { label: string; title: string; body: string }> = {
  pick: {
    label: 'What to look after',
    title: 'What should I look after?',
    body: 'Pick any. You can add more later from Routines.',
  },
  connect: {
    label: 'Connect',
    title: 'Connect what these need',
    body: "You sign in on Google's own page. I only use what each job needs.",
  },
  authority: {
    label: 'Permissions',
    title: 'How much can I do alone?',
    body: 'Asking first is the safe start. You can change this any time in Settings.',
  },
  enable: {
    label: 'Turn on',
    title: 'Turn them on',
    body: 'They run while you are away. Results land in Activity, and decisions come to Needs you.',
  },
  alerts: {
    label: 'Alerts',
    title: 'So I can reach you when I need a decision',
    body: 'This device tells you, even with Hikiuke closed. Tapping opens that exact decision.',
  },
};

const RETURN_ERRORS: Record<string, string> = {
  declined: 'You cancelled on Google’s page. Nothing was connected.',
  not_active: 'Google didn’t finish connecting. Try again.',
  unknown_attempt: 'That connect link expired. Try again.',
  missing: 'That connect link expired. Try again.',
};

function stepsFor(picks: readonly PickId[]): WelcomeStep[] {
  const routine = picks.some((id) => PICK_BY_ID[id].routine);
  const accounts = providersFor(picks).length > 0;
  return WELCOME_STEPS.filter((step) => {
    if (step === 'connect') return accounts;
    if (step === 'authority' || step === 'enable') return routine;
    return true;
  });
}

function savedPicks(): PickId[] {
  try {
    const parsed: unknown = JSON.parse(sessionStorage.getItem(PICKS_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isPickId) : [];
  } catch {
    return [];
  }
}

/**
 * First run (flows.md §11): what to look after → connect what that needs → how much I may do
 * alone → turn it on → alerts. Every step can be skipped; Home's guide cards teach the same.
 */
export function WelcomeFlow({ initial }: { initial: WelcomeInitial }) {
  const router = useRouter();
  const [picks, setPicks] = useState<PickId[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [step, setStep] = useState<WelcomeStep>(initial.step);
  const handledReturn = useRef(false);

  useEffect(() => {
    const saved = savedPicks();
    setPicks(saved);
    setLoaded(true);
    // Without picks (another tab, cleared storage) later steps make no sense: start over.
    if (saved.length === 0) setStep('pick');
  }, []);

  useEffect(() => {
    if (handledReturn.current) return;
    handledReturn.current = true;
    const { provider, error } = initial.returned;
    if (provider && provider in PROVIDER_INFO) {
      toast.success(`${PROVIDER_INFO[provider as WelcomeProvider].name} connected`);
    }
    if (error)
      toast.error("Couldn't connect", { description: RETURN_ERRORS[error] ?? 'Try again.' });
    if (provider || error) router.replace('/welcome?step=connect');
  }, [initial.returned, router]);

  const steps = stepsFor(picks);
  const index = Math.max(steps.indexOf(step), 0);
  const copy = COPY[step];

  const finish = useMutation({
    mutationFn: api.finishWelcome,
    onSuccess: () => {
      sessionStorage.removeItem(PICKS_KEY);
      router.push(picks.includes('errands') ? '/home#hand-over' : '/home');
    },
    onError: (error) => toast.error("Couldn't save that", { description: error.message }),
  });

  function go(next: WelcomeStep | undefined) {
    if (!next) {
      finish.mutate();
      return;
    }
    setStep(next);
    router.replace(`/welcome?step=${next}`, { scroll: false });
  }

  function toggle(id: PickId) {
    const next = picks.includes(id) ? picks.filter((p) => p !== id) : [...picks, id];
    setPicks(next);
    sessionStorage.setItem(PICKS_KEY, JSON.stringify(next));
  }

  const missingNames = providersFor(picks)
    .filter(({ provider, required }) => required && !initial.connected[provider])
    .map(({ provider }) => PROVIDER_INFO[provider].name);
  const missingRequired = missingNames.length > 0;
  const canContinue =
    (step === 'pick' && picks.length > 0) ||
    (step === 'connect' && !missingRequired) ||
    step === 'authority' ||
    step === 'alerts';
  const isLast = index === steps.length - 1;

  return (
    <main className="relative flex min-h-svh items-start justify-center px-4 py-10 sm:py-16">
      <div className="wallpaper" aria-hidden="true" />
      <div className="relative z-[1] w-full max-w-lg space-y-8 rounded-[28px] bg-panel p-6 shadow-float sm:p-8">
        <div className="flex items-center justify-between">
          <Mark className="size-7" />
          <button
            type="button"
            disabled={finish.isPending}
            onClick={() => finish.mutate()}
            className="text-[13px] text-muted-foreground hover:text-foreground"
          >
            Skip for now
          </button>
        </div>

        <div className="space-y-3">
          <div className="flex gap-1.5" aria-hidden>
            {steps.map((s, i) => (
              <span
                key={s}
                className={cn(
                  'h-1 flex-1 rounded-full',
                  i <= index ? 'bg-foreground' : 'bg-border',
                )}
              />
            ))}
          </div>
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-text-3">
            Step {index + 1} of {steps.length} · {copy.label}
          </p>
          <div className="space-y-1.5">
            <h1 className="text-[24px] leading-tight tracking-tight">{copy.title}</h1>
            <p className="text-[14px] text-muted-foreground">{copy.body}</p>
          </div>
        </div>

        {!loaded && <div className="h-64" aria-hidden />}
        {loaded && step === 'pick' && <PickStep picks={picks} onToggle={toggle} />}
        {loaded && step === 'connect' && (
          <ConnectStep picks={picks} connected={initial.connected} />
        )}
        {loaded && step === 'authority' && <AuthorityStep />}
        {loaded && step === 'enable' && (
          <EnableStep
            picks={picks}
            alreadyOn={initial.routinesOn}
            onDone={() => go(steps[index + 1])}
          />
        )}
        {loaded && step === 'alerts' && (
          <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-card px-4 py-4">
            <p className="text-[14px] font-medium">Alerts on this device</p>
            <AlertsSetting />
          </div>
        )}

        <div className="flex items-center justify-between gap-3">
          {index > 0 ? (
            <Button variant="ghost" onClick={() => go(steps[index - 1])}>
              Back
            </Button>
          ) : (
            <span />
          )}
          {step !== 'enable' && (
            <Button
              size="lg"
              disabled={!canContinue || finish.isPending}
              onClick={() => go(isLast ? undefined : steps[index + 1])}
            >
              {isLast ? (finish.isPending ? 'Opening Home…' : 'Go to Home') : 'Continue'}
            </Button>
          )}
        </div>
        {step === 'connect' && missingRequired && (
          <p className="text-center text-[12.5px] text-text-3">
            Connect {missingNames.join(' and ')} to continue, or skip for now.
          </p>
        )}
      </div>
    </main>
  );
}
