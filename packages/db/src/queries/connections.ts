/** The owner's connected accounts (Composio for Google and Slack). */

import type { AccountProvider, ConnectionStatus } from '@hikiuke/core/providers';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../client.ts';
import { connections } from '../schema.ts';

export async function listConnections(userId: string) {
  return db
    .select()
    .from(connections)
    .where(eq(connections.userId, userId))
    .orderBy(desc(connections.updatedAt));
}

/** The account a job uses for a provider: the most recently updated active one. */
export async function getActiveConnection(userId: string, provider: AccountProvider) {
  const [row] = await db
    .select()
    .from(connections)
    .where(
      and(
        eq(connections.userId, userId),
        eq(connections.provider, provider),
        eq(connections.status, 'active'),
      ),
    )
    .orderBy(desc(connections.updatedAt))
    .limit(1);
  return row ?? null;
}

export async function getConnectionByExternalId(userId: string, externalId: string) {
  const [row] = await db
    .select()
    .from(connections)
    .where(and(eq(connections.userId, userId), eq(connections.externalId, externalId)));
  return row ?? null;
}

export async function upsertConnection(values: {
  userId: string;
  provider: AccountProvider;
  externalId: string;
  status: ConnectionStatus;
  accountLabel?: string | null;
}) {
  const now = new Date();
  const [row] = await db
    .insert(connections)
    .values({ ...values, updatedAt: now })
    .onConflictDoUpdate({
      target: [connections.provider, connections.externalId],
      set: { status: values.status, accountLabel: values.accountLabel ?? null, updatedAt: now },
      // A connection id belongs to one user; never let a callback move it to another.
      setWhere: eq(connections.userId, values.userId),
    })
    .returning();
  return row ?? null;
}

export async function setConnectionStatus(
  userId: string,
  connectionId: string,
  status: ConnectionStatus,
) {
  const [row] = await db
    .update(connections)
    .set({ status, updatedAt: new Date() })
    .where(and(eq(connections.userId, userId), eq(connections.id, connectionId)))
    .returning();
  return row ?? null;
}

/**
 * Webhook routing only: which owner a provider's account belongs to. Provider and external id are
 * unique together, so this finds at most one row. Everything after it filters by that owner.
 */
export async function findConnectionForWebhook(provider: AccountProvider, externalId: string) {
  const [row] = await db
    .select()
    .from(connections)
    .where(and(eq(connections.provider, provider), eq(connections.externalId, externalId)));
  return row ?? null;
}
