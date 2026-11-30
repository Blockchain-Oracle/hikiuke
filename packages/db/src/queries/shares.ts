/** Public replay links (PLAN M9): one live link per run, found by its token's hash. */

import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { db } from '../client.ts';
import { shareLinks } from '../schema.ts';

/** Turns off every link to a run. */
export async function revokeShareLinks(userId: string, runId: string): Promise<void> {
  await db
    .update(shareLinks)
    .set({ revokedAt: new Date() })
    .where(
      and(eq(shareLinks.userId, userId), eq(shareLinks.runId, runId), isNull(shareLinks.revokedAt)),
    );
}

/** A new link replaces any earlier one, so a run never has two live links. */
export async function createShareLink(values: {
  userId: string;
  runId: string;
  tokenHash: string;
  expiresAt: Date;
}): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .update(shareLinks)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(shareLinks.userId, values.userId),
          eq(shareLinks.runId, values.runId),
          isNull(shareLinks.revokedAt),
        ),
      );
    await tx.insert(shareLinks).values(values);
  });
}

const live = () => and(isNull(shareLinks.revokedAt), gt(shareLinks.expiresAt, new Date()));

/** The run's live link, for the owner's Share panel (the token itself is never stored). */
export async function getLiveShareLink(userId: string, runId: string) {
  const [row] = await db
    .select({
      expiresAt: shareLinks.expiresAt,
      views: shareLinks.views,
      createdAt: shareLinks.createdAt,
    })
    .from(shareLinks)
    .where(and(eq(shareLinks.userId, userId), eq(shareLinks.runId, runId), live()));
  return row ?? null;
}

/** Whose run a live token opens, or null when it's unknown, expired or turned off. */
export async function findLiveShareLink(tokenHash: string) {
  const [row] = await db
    .select({
      id: shareLinks.id,
      userId: shareLinks.userId,
      runId: shareLinks.runId,
      expiresAt: shareLinks.expiresAt,
    })
    .from(shareLinks)
    .where(and(eq(shareLinks.tokenHash, tokenHash), live()));
  return row ?? null;
}

export async function countShareView(id: string): Promise<void> {
  await db
    .update(shareLinks)
    .set({ views: sql`${shareLinks.views} + 1` })
    .where(eq(shareLinks.id, id));
}
