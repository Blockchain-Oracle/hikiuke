import { randomBytes } from 'node:crypto';
import { ACCOUNT_PROVIDERS, type AccountProvider } from '@hikiuke/core/providers';
import { upsertConnection } from '@hikiuke/db/queries/connections';
import {
  isComposioConfigured,
  type KeyScheme,
  listCatalogueApps,
  startConnection,
} from '@hikiuke/integrations/composio';
import { installUrl, isGitHubAppConfigured } from '@hikiuke/integrations/github';
import { NextResponse } from 'next/server';
import { apiError, withUser } from '@/lib/api';

/** Providers whose connect flow is live; the rest join as their stage lands. */
const CONNECTABLE: readonly AccountProvider[] = [
  'gmail',
  'googlecalendar',
  'googledrive',
  'slack',
  'github',
];
const INSTALL_STATE_BYTES = 24;

/** Starts the provider's own consent screen; the callback below verifies the result. */
export const POST = withUser<{ provider: string }>(async ({ userId, params, request }) => {
  const provider = params.provider as AccountProvider;
  const core = ACCOUNT_PROVIDERS.includes(provider);
  if (core && !CONNECTABLE.includes(provider)) {
    return apiError(400, 'not_connectable', 'This account type can’t be connected yet.');
  }
  // Any other app must be in Hikiuke's catalogue: one-click sign-in, or the person's own key.
  let keyScheme: KeyScheme | null = null;
  if (!core) {
    if (!isComposioConfigured()) {
      return apiError(503, 'no_composio', 'COMPOSIO_API_KEY is not set on this server.');
    }
    const app = (await listCatalogueApps()).find((a) => a.slug === params.provider);
    if (!app || app.auth === 'none') {
      return apiError(400, 'not_connectable', 'This app can’t be connected from Hikiuke.');
    }
    keyScheme = app.keyScheme;
  }
  if (provider === 'github') {
    if (!isGitHubAppConfigured()) {
      return apiError(503, 'no_github_app', 'The GitHub App keys are not set on this server.');
    }
    // GitHub's install page, where the owner picks repositories; it comes back with this state.
    const state = randomBytes(INSTALL_STATE_BYTES).toString('base64url');
    await upsertConnection({ userId, provider, externalId: `install:${state}`, status: 'pending' });
    return NextResponse.json({ redirectUrl: installUrl(state) });
  }
  if (!isComposioConfigured()) {
    return apiError(503, 'no_composio', 'COMPOSIO_API_KEY is not set on this server.');
  }
  // Connects started inside the welcome steps come back there; everything else to Connections.
  const fromWelcome = new URL(request.url).searchParams.get('return') === 'welcome';
  const callbackUrl = new URL(
    fromWelcome ? '/api/v1/connections/callback/welcome' : '/api/v1/connections/callback',
    process.env.BETTER_AUTH_URL,
  ).toString();
  const started = await startConnection(userId, provider, callbackUrl, keyScheme);
  // A pending row ties the attempt to this user; the callback must find it.
  await upsertConnection({
    userId,
    provider,
    externalId: started.connectedAccountId,
    status: 'pending',
  });
  return NextResponse.json({ redirectUrl: started.redirectUrl });
});
