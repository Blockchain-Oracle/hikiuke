import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { SocialSignIn } from '@/components/auth/social-sign-in';
import { Mark } from '@/components/brand/mark';
import { hasGitHubSignIn, hasGoogleSignIn, missingKeys } from '@/lib/env';
import { optionalSession } from '@/lib/session';

export const metadata: Metadata = { title: 'Sign in' };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ deleted?: string }>;
}) {
  if (await optionalSession()) redirect('/home');
  const { deleted } = await searchParams;

  const providers = [
    ...(hasGoogleSignIn ? (['google'] as const) : []),
    ...(hasGitHubSignIn ? (['github'] as const) : []),
  ];
  const missing = missingKeys();

  return (
    <main className="relative flex min-h-svh items-center justify-center px-4">
      <div className="wallpaper" aria-hidden="true" />
      <div className="relative z-[1] w-full max-w-sm space-y-8 rounded-[28px] bg-panel p-7 shadow-float">
        <div className="space-y-4 text-center">
          <Link href="/" className="inline-flex" aria-label="Hikiuke">
            <Mark className="size-9" />
          </Link>
          <div className="space-y-1.5">
            <h1 className="text-[22px] tracking-tight">Sign in to Hikiuke</h1>
            <p className="text-[14px] text-muted-foreground">
              Hand work to your agent and walk away.
            </p>
          </div>
        </div>

        {deleted === '1' && (
          <p className="rounded-2xl bg-done/10 px-4 py-3 text-center text-[14px] text-done">
            Your workspace and everything it kept are gone.
          </p>
        )}

        {providers.length > 0 && <SocialSignIn providers={[...providers]} />}

        <div className="space-y-2 text-center">
          <p className="text-[13px] text-muted-foreground">Just looking?</p>
          <Link
            href="/try"
            className="inline-flex h-11 w-full items-center justify-center rounded-full bg-[var(--accent-color)] text-[14px] font-semibold text-white transition-opacity hover:opacity-90"
          >
            Try it now · free, no sign-up
          </Link>
        </div>

        {missing.length > 0 && (
          <div className="space-y-3 rounded-xl border border-needs-you/30 bg-needs-you/8 p-4 text-[13px]">
            <p className="font-medium">This copy of Hikiuke isn't fully set up yet</p>
            <ul className="space-y-2.5">
              {missing.map((key) => (
                <li key={key.name} className="space-y-0.5">
                  <code className="font-mono text-[12px]">{key.name}</code>
                  <p className="text-muted-foreground">
                    {key.purpose} {key.whereToGetIt}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="text-center text-[12px] leading-relaxed text-text-3">
          Signing in shares only your name and email. Gmail, Calendar and the rest are separate
          connections you choose later. See our{' '}
          <Link href="/privacy" className="underline underline-offset-2">
            Privacy
          </Link>{' '}
          and{' '}
          <Link href="/terms" className="underline underline-offset-2">
            Terms
          </Link>
          .
        </p>
      </div>
    </main>
  );
}
