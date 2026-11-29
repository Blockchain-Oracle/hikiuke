import type { Metadata } from 'next';
import Link from 'next/link';
import { Mark } from '@/components/brand/mark';
import { Button } from '@/components/ui/button';
import { optionalSession } from '@/lib/session';

export const metadata: Metadata = { title: "Sign-in didn't finish" };

/**
 * Where a sign-in or "add a sign-in method" lands when it fails (Better Auth's `onAPIError`).
 * Every code gets plain words and the one next step; unknown codes still say what to do.
 */
const EXPLANATIONS: Record<string, string> = {
  access_denied: 'You cancelled on the sign-in page. Nothing changed.',
  account_already_linked_to_different_user:
    'That account is already the way into a different Hikiuke account. Sign in with it there and remove it under Settings, or use another account.',
  email_does_not_match:
    "That account uses a different email from this one, so it can't be added here.",
  linking_different_emails_not_allowed:
    "That account uses a different email from this one, so it can't be added here.",
  email_not_found:
    "The provider didn't share an email address, so Hikiuke can't use that account. Add a public or verified email there and try again.",
  email_not_verified:
    "The email on that account isn't verified yet. Verify it with the provider, then try again.",
  unable_to_link_account: "That account couldn't be added. Try again in a moment.",
  unable_to_get_user_info: "The provider didn't send your profile. Try again in a moment.",
  state_mismatch: 'This sign-in link expired or was opened twice. Start again.',
  state_not_found: 'This sign-in link expired or was opened twice. Start again.',
  state_invalid: 'This sign-in link expired or was opened twice. Start again.',
  invalid_code: 'This sign-in link expired or was opened twice. Start again.',
  no_code: 'This sign-in link expired or was opened twice. Start again.',
};

const FALLBACK =
  "Signing in didn't finish. Start again, and if it keeps happening, try the other sign-in method.";

export default async function AuthErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ error }, session] = await Promise.all([searchParams, optionalSession()]);
  const code = error?.toLowerCase() ?? null;
  const explanation = (code && EXPLANATIONS[code]) || FALLBACK;

  return (
    <main className="flex min-h-svh items-center justify-center px-4">
      <div className="w-full max-w-sm space-y-6 text-center">
        <Link href="/" className="inline-flex" aria-label="Hikiuke">
          <Mark className="size-9" />
        </Link>
        <div className="space-y-2">
          <h1 className="text-[22px] tracking-tight">Sign-in didn't finish</h1>
          <p className="text-[14px] text-muted-foreground">{explanation}</p>
        </div>
        <Button asChild size="lg" className="h-11 w-full rounded-full">
          {session ? (
            <Link href="/settings">Back to Settings</Link>
          ) : (
            <Link href="/sign-in">Back to sign in</Link>
          )}
        </Button>
        {code && <p className="font-mono text-[11px] text-text-3">Code: {code}</p>}
      </div>
    </main>
  );
}
