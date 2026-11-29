import 'server-only';

import { auth } from '@/lib/auth';

/**
 * The owner's own GitHub token from their linked GitHub sign-in (refreshed if it expired), used
 * only to check which installations are theirs. Null when GitHub isn't one of their sign-ins.
 */
export async function ownerGitHubToken(headers: Headers): Promise<string | null> {
  const accounts = await auth.api.listUserAccounts({ headers });
  const github = accounts.find((account) => account.providerId === 'github');
  if (!github) return null;
  const tokens = await auth.api
    .getAccessToken({ body: { accountId: github.id }, headers })
    .catch(() => null);
  return tokens?.accessToken ?? null;
}
