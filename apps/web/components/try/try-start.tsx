'use client';

import { cn } from 'cn';
import { Check, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Mark } from '@/components/brand/mark';
import { authClient } from '@/lib/auth-client';

const STEPS = [
  'Making your own workspace',
  'Starting your agent',
  'Search, a hosted browser and your alerts ready',
] as const;

const RATE_LIMITED = 429;
const PROMISES = [
  'Hand it a job and walk away. It opens a thread and works while you are gone.',
  'Nothing is sent, booked or paid without your OK. Stop everything is one tap.',
  'Watch it browse live, and replay every step afterwards.',
];

/**
 * The start screen of a trial: each step ticks when it has really happened, then the app opens.
 * A failure says what happened and what to do, never a spinner forever.
 */
export function TryStart() {
  const router = useRouter();
  const [done, setDone] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      const result = await authClient.signIn.anonymous();
      if (result.error) {
        setError(
          result.error.status === RATE_LIMITED
            ? 'This network has started ten trials today, so it stays free for everyone. Sign in with Google or GitHub instead; it takes a few seconds.'
            : "Couldn't start a trial just now. Try again, or sign in with Google or GitHub.",
        );
        return;
      }
      setDone(1);
      // The agent thread is created on first request; this makes sure it exists before Home opens.
      const threads = await fetch('/api/v1/threads');
      if (!threads.ok) {
        setError("Your workspace started, but your agent didn't answer. Try again.");
        return;
      }
      setDone(2);
      const health = await fetch('/api/health').catch(() => null);
      setDone(3);
      if (!health?.ok) console.warn('[try] health check failed; continuing');
      router.replace('/home');
    })();
  }, [router]);

  return (
    <main className="grid min-h-dvh md:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden overflow-hidden bg-[#0b0b0e] p-10 text-white md:flex md:flex-col">
        <div
          className="pointer-events-none absolute inset-0 opacity-50"
          style={{
            background:
              'radial-gradient(at 0% 0%, #8b7bff 0, transparent 55%), radial-gradient(at 100% 100%, #45b8ff 0, transparent 55%)',
            WebkitMask: 'url(/wallpaper/doodles.svg) repeat',
            mask: 'url(/wallpaper/doodles.svg) repeat',
            WebkitMaskSize: '420px',
            maskSize: '420px',
          }}
        />
        <div className="relative flex items-center gap-2.5 text-[17px] font-semibold">
          <Mark className="[&_rect:first-child]:fill-white [&_path]:stroke-[#0b0b0e] [&_rect:last-child]:fill-[#0b0b0e]" />
          Hikiuke
        </div>
        <div className="relative mt-auto mb-auto max-w-lg">
          <h1 className="text-[44px] leading-[1.05] font-semibold tracking-tight">
            <span className="text-white/55">Hand it over.</span>
            <br />
            Walk away.
          </h1>
          <ul className="mt-8 space-y-3">
            {PROMISES.map((p) => (
              <li key={p} className="flex gap-3 text-[15.5px] leading-snug text-white/80">
                <Check className="mt-0.5 size-4.5 shrink-0 text-[#8b7bff]" />
                {p}
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="flex flex-col items-center justify-center px-6 py-16">
        <div className="w-full max-w-sm">
          <h2 className="text-[28px] font-semibold tracking-tight">
            <span className="text-muted-foreground">Starting</span> your agent
          </h2>
          <p className="mt-1.5 text-[15px] text-muted-foreground">
            It's yours for 24 hours. Keep it with Google or GitHub any time.
          </p>
          <ol className="mt-6 space-y-3 rounded-2xl border border-border bg-card p-4">
            {STEPS.map((step, i) => {
              const finished = i < done;
              const current = i === done && !error;
              return (
                <li key={step} className="flex items-center gap-3 text-[15px]">
                  <span
                    className={cn(
                      'flex size-6 shrink-0 items-center justify-center rounded-full',
                      finished ? 'bg-done text-white' : 'bg-foreground/[0.06]',
                    )}
                  >
                    {finished ? (
                      <Check className="size-3.5" strokeWidth={3} />
                    ) : current ? (
                      <Loader2 className="size-3.5 animate-spin text-[var(--accent-color)]" />
                    ) : null}
                  </span>
                  <span className={finished || current ? '' : 'text-muted-foreground'}>{step}</span>
                </li>
              );
            })}
          </ol>
          {error && (
            <div className="mt-4 rounded-2xl bg-failed/10 p-4 text-[14px] text-failed">
              <p>{error}</p>
              <div className="mt-3 flex gap-3">
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="font-semibold underline-offset-2 hover:underline"
                >
                  Try again
                </button>
                <Link href="/sign-in" className="font-semibold underline-offset-2 hover:underline">
                  Sign in
                </Link>
              </div>
            </div>
          )}
          <Link
            href="/"
            className="mt-6 inline-block text-[14px] text-muted-foreground hover:text-foreground"
          >
            ← Back
          </Link>
        </div>
      </section>
    </main>
  );
}
