import { listConnections } from '@hikiuke/db/queries/connections';
import { isComposioConfigured, listCatalogueApps } from '@hikiuke/integrations/composio';
import { NextResponse } from 'next/server';
import { apiError, withUser } from '@/lib/api';

/**
 * Every app the owner can connect (messenger.md, M2b): Composio's catalogue, most used first, with
 * which ones this owner has already connected.
 */
export const GET = withUser(async ({ userId }) => {
  if (!isComposioConfigured()) {
    return apiError(503, 'no_composio', 'COMPOSIO_API_KEY is not set on this server.');
  }
  const [apps, connections] = await Promise.all([listCatalogueApps(), listConnections(userId)]);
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
