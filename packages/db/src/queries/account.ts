/**
 * Keeping a trial and deleting an account (messenger.md §8). Moving is one transaction: every row
 * the trial made becomes the real account's, so nothing is copied and nothing is lost.
 */

import { uploadPrefix } from '@hikiuke/core/attachments';
import { and, eq, lt, ne, sql } from 'drizzle-orm';
import { db } from '../client.ts';
import { connections, runs, threads, user } from '../schema.ts';

/** Tables whose rows belong to one user and carry no per-user uniqueness. */
const OWNED_TABLES = [
  'routines',
  'runs',
  'run_events',
  'approvals',
  'questions',
  'notices',
  'run_resources',
  'results',
  'devices',
  'run_notes',
  'agent_notes',
  'connections',
  'share_links',
  'scheduled_calls',
] as const;

/**
 * Moves everything from a trial user to the account it is being kept with. Settings and limits
 * the real account already has stay; the trial's own agent thread folds into the real one.
 */
export async function moveAccount(fromUserId: string, toUserId: string) {
  await db.transaction(async (tx) => {
    for (const table of OWNED_TABLES) {
      await tx.execute(
        sql`UPDATE ${sql.identifier(table)} SET user_id = ${toUserId} WHERE user_id = ${fromUserId}`,
      );
    }
    // Threads: the trial's job threads move; its agent thread goes if the account has one.
    const [target] = await tx
      .select({ id: threads.id })
      .from(threads)
      .where(and(eq(threads.userId, toUserId), eq(threads.kind, 'agent')));
    if (target) {
      await tx
        .delete(threads)
        .where(and(eq(threads.userId, fromUserId), eq(threads.kind, 'agent')));
    }
    await tx.execute(sql`UPDATE threads SET user_id = ${toUserId} WHERE user_id = ${fromUserId}`);
    await tx.execute(sql`
      UPDATE mail_items SET user_id = ${toUserId}
      WHERE user_id = ${fromUserId}
        AND message_id NOT IN (SELECT message_id FROM mail_items WHERE user_id = ${toUserId})`);
    await tx.execute(sql`
      UPDATE allowed_recipients SET user_id = ${toUserId}
      WHERE user_id = ${fromUserId}
        AND address NOT IN (SELECT address FROM allowed_recipients WHERE user_id = ${toUserId})`);
    for (const table of ['user_settings', 'agent_controls', 'budgets'] as const) {
      await tx.execute(sql`
        UPDATE ${sql.identifier(table)} SET user_id = ${toUserId}
        WHERE user_id = ${fromUserId}
          AND NOT EXISTS (SELECT 1 FROM ${sql.identifier(table)} WHERE user_id = ${toUserId})`);
    }
    // Files the trial attached move to the account's own folder (the caller moves the objects);
    // the requests and notes that name them follow.
    const from = uploadPrefix(fromUserId);
    const to = uploadPrefix(toUserId);
    await tx.execute(sql`
      UPDATE runs SET request = replace(request, ${from}, ${to})
      WHERE user_id = ${toUserId} AND position(${from} in request) > 0`);
    await tx.execute(sql`
      UPDATE run_notes SET text = replace(text, ${from}, ${to})
      WHERE user_id = ${toUserId} AND position(${from} in text) > 0`);
    await tx.execute(sql`
      UPDATE agent_notes SET data = replace(data::text, ${from}, ${to})::jsonb
      WHERE user_id = ${toUserId} AND position(${from} in data::text) > 0`);
    // Accounts a trial connected live under the trial's provider identity: ask to reconnect them.
    await tx
      .update(connections)
      .set({ status: 'expired' })
      .where(
        and(
          eq(connections.userId, toUserId),
          eq(connections.status, 'active'),
          ne(connections.provider, 'github'),
          sql`
        ${connections.createdAt} > (SELECT created_at FROM "user" WHERE id = ${fromUserId})`,
        ),
      );
  });
}

/** Trials past their end, for the hourly clean-up. */
export async function listExpiredTrials(olderThan: Date) {
  return db
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.isAnonymous, true), lt(user.createdAt, olderThan)));
}

/** Deletes the user row; every owned row goes with it (cascade). External clean-up comes first. */
export async function deleteUser(userId: string) {
  await db.delete(user).where(eq(user.id, userId));
}

/** Every run's id, so its stored frames can be deleted with the account. */
export async function listUserRunIds(userId: string): Promise<string[]> {
  const rows = await db.select({ id: runs.id }).from(runs).where(eq(runs.userId, userId));
  return rows.map((r) => r.id);
}

export async function listUserConnections(userId: string) {
  return db.select().from(connections).where(eq(connections.userId, userId));
}
