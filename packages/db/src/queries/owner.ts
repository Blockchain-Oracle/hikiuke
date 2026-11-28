/** Everything a run needs to know about the person it works for. */

import { DEFAULT_AUTHORITY } from '@hikiuke/core/actions';
import { DEFAULT_DAILY_COST_LIMIT_MICROS, DEFAULT_DAILY_RUN_LIMIT } from '@hikiuke/core/constants';
import { and, count, eq, gte, sum } from 'drizzle-orm';
import { db } from '../client.ts';
import { allowedRecipients, budgets, runs, user, userSettings } from '../schema.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

export async function getOwner(userId: string) {
  const [row] = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      timezone: userSettings.timezone,
      authority: userSettings.authority,
    })
    .from(user)
    .leftJoin(userSettings, eq(userSettings.userId, user.id))
    .where(eq(user.id, userId));
  if (!row) return null;
  return {
    ...row,
    timezone: row.timezone ?? 'UTC',
    authority: { ...DEFAULT_AUTHORITY, ...(row.authority ?? {}) },
  };
}

export async function listAllowedRecipients(userId: string): Promise<string[]> {
  const rows = await db
    .select({ address: allowedRecipients.address })
    .from(allowedRecipients)
    .where(eq(allowedRecipients.userId, userId));
  return rows.map((r) => r.address.toLowerCase());
}

export async function addAllowedRecipient(userId: string, address: string) {
  await db
    .insert(allowedRecipients)
    .values({ userId, address: address.trim().toLowerCase() })
    .onConflictDoNothing();
}

export async function removeAllowedRecipient(userId: string, address: string) {
  await db
    .delete(allowedRecipients)
    .where(
      and(
        eq(allowedRecipients.userId, userId),
        eq(allowedRecipients.address, address.toLowerCase()),
      ),
    );
}

export interface DailyUsage {
  readonly runs: number;
  readonly costMicros: number;
  readonly runLimit: number;
  readonly costLimitMicros: number;
}

/** Runs started and model spend in the last 24 hours, against the owner's limits. */
export async function getDailyUsage(userId: string): Promise<DailyUsage> {
  const since = new Date(Date.now() - DAY_MS);
  const [[usage], [limits]] = await Promise.all([
    db
      .select({ runs: count(), cost: sum(runs.costMicros) })
      .from(runs)
      .where(and(eq(runs.userId, userId), gte(runs.createdAt, since))),
    db.select().from(budgets).where(eq(budgets.userId, userId)),
  ]);
  return {
    runs: usage?.runs ?? 0,
    costMicros: Number(usage?.cost ?? 0),
    runLimit: limits?.dailyRunLimit ?? DEFAULT_DAILY_RUN_LIMIT,
    costLimitMicros: limits?.dailyCostLimitMicros ?? DEFAULT_DAILY_COST_LIMIT_MICROS,
  };
}

/** For operator scripts (Trap Pack runner): a user by sign-in email. */
export async function findUserIdByEmail(email: string): Promise<string | null> {
  const [row] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
  return row?.id ?? null;
}
