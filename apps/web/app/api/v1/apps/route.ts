import { listConnections } from '@hikiuke/db/queries/connections';
import { isComposioConfigured, listCatalogueApps } from '@hikiuke/integrations/composio';
import { NextResponse } from 'next/server';
import { apiError, withUser } from '@/lib/api';

/**
 * Every app the owner can connect (messenger.md, M2b): Composio's catalogue, most used first, with
 * which ones this owner has already connected.
 */
export const GET = withUser(async ({ userId, request }) => {
  if (!isComposioConfigured()) {
    return apiError(503, 'no_composio', 'COMPOSIO_API_KEY is not set on this server.');
  }
  const onlyConnected = new URL(request.url).searchParams.get('connected') === '1';
  const [apps, connections] = await Promise.all([listCatalogueApps(), listConnections(userId)]);
  if (onlyConnected) {
    // The composer's menu: just the apps this owner connected, small enough to load anywhere.
    const active = new Set(
      connections.filter((c) => c.status === 'active').map((c) => c.provider as string),
    );
    return NextResponse.json({
      apps: apps
        .filter((a) => active.has(a.slug))
        .map((a) => ({ slug: a.slug, name: a.name, logo: a.logo })),
    });
  }
  const connected = new Map(
    connections
      .filter((c) => c.status === 'active')
      .map((c) => [c.provider as string, c.accountLabel]),
  );
  return NextResponse.json({
    apps: apps.map((app) => ({
      ...app,
      connected: connected.has(app.slug),
      accountLabel: connected.get(app.slug) ?? null,
    })),
  });
});
