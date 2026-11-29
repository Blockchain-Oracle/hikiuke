import { listConnections, setConnectionStatus } from '@hikiuke/db/queries/connections';
import { deleteConnectedAccount } from '@hikiuke/integrations/composio';
import { NextResponse } from 'next/server';
import { apiError, withUser } from '@/lib/api';
import { afterDisconnect } from '@/lib/server/routine-connections';

/**
 * Disconnect: revoke at the provider through Composio, mark it revoked here, and pause every
 * routine that needs it (named in the response, so the owner knows what stopped).
 */
export const DELETE = withUser<{ connectionId: string }>(async ({ userId, params }) => {
  const connection = (await listConnections(userId)).find((c) => c.id === params.connectionId);
  if (!connection)
    return apiError(
      404,
      'not_found',
      "This connection doesn't exist, or it belongs to another account.",
    );
  await deleteConnectedAccount(connection.externalId).catch((error: unknown) => {
    console.warn(
      '[connections] provider revoke failed',
      error instanceof Error ? error.message : error,
    );
  });
  await setConnectionStatus(userId, connection.id, 'revoked');
  const paused = await afterDisconnect(userId, connection);
  return NextResponse.json({ ok: true, paused });
});
