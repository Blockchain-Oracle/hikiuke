import { NextResponse } from 'next/server';
import { SIGN_IN_PROVIDERS, type SignInProvider } from '@/components/auth/provider-logo';
import { withUser } from '@/lib/api';
import { auth } from '@/lib/auth';
import { hasGitHubSignIn, hasGoogleSignIn } from '@/lib/env';

const ENABLED: Record<SignInProvider, boolean> = {
  google: hasGoogleSignIn,
  github: hasGitHubSignIn,
};

/** Every way into this account this copy of Hikiuke offers, and which are added (Settings › Account). */
export const GET = withUser(async ({ request }) => {
  const accounts = await auth.api.listUserAccounts({ headers: request.headers });
  const methods = SIGN_IN_PROVIDERS.flatMap((provider) => {
    const account = accounts.find((a) => a.providerId === provider);
    if (!account && !ENABLED[provider]) return [];
    return [
      {
        provider,
        accountId: account?.id ?? null,
        addedAt: account ? new Date(account.createdAt).toISOString() : null,
      },
    ];
  });
  return NextResponse.json({ methods });
});
