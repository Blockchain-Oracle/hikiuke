/**
 * Deleting an account everywhere (messenger.md §8): revoke what it connected at the provider,
 * then delete every row. Used by Settings › Delete and by the trial expiry.
 */

import { deleteUser, listUserConnections } from '@hikiuke/db/queries/account';
import { deleteConnectedAccount } from '@hikiuke/integrations/composio';
import { uninstall } from '@hikiuke/integrations/github';

export interface DeletionReceipt {
  connectionsRevoked: number;
  connectionsFailed: number;
}

export async function deleteAccountEverywhere(userId: string): Promise<DeletionReceipt> {
  const connections = await listUserConnections(userId);
  let revoked = 0;
  let failed = 0;
  for (const c of connections) {
    if (c.status === 'revoked') continue;
    try {
      if (c.provider === 'github') await uninstall(Number(c.externalId));
      else await deleteConnectedAccount(c.externalId);
      revoked += 1;
    } catch (error) {
      failed += 1;
      console.warn(
        '[account] revoke failed',
        c.provider,
        error instanceof Error ? error.message : error,
      );
    }
  }
  await deleteUser(userId);
  return { connectionsRevoked: revoked, connectionsFailed: failed };
}
