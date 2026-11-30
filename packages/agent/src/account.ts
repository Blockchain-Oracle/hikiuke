/**
 * Deleting an account everywhere (messenger.md §8): revoke what it connected at the provider,
 * delete its stored files, then delete every row. Used by Settings › Delete and by the trial expiry.
 */

import { uploadPrefix } from '@hikiuke/core/attachments';
import { deleteUser, listUserConnections, listUserRunIds } from '@hikiuke/db/queries/account';
import { deleteConnectedAccount } from '@hikiuke/integrations/composio';
import { uninstall } from '@hikiuke/integrations/github';
import { deletePrefix, runPrefix } from '@hikiuke/integrations/storage';

export interface DeletionReceipt {
  connectionsRevoked: number;
  connectionsFailed: number;
  /** Stored files deleted: attachments and replay frames. */
  filesDeleted: number;
}

/** The account's attachments and every run's replay frames. Rows go after, so ids are still known. */
async function deleteStoredFiles(userId: string): Promise<number> {
  const prefixes = [uploadPrefix(userId), ...(await listUserRunIds(userId)).map(runPrefix)];
  let deleted = 0;
  for (const prefix of prefixes) deleted += await deletePrefix(prefix);
  return deleted;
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
  let filesDeleted = 0;
  try {
    filesDeleted = await deleteStoredFiles(userId);
  } catch (error) {
    console.warn('[account] file delete failed', error instanceof Error ? error.message : error);
  }
  await deleteUser(userId);
  return { connectionsRevoked: revoked, connectionsFailed: failed, filesDeleted };
}
