/** Facts Home's guide cards are built from: what is set up, and what has produced a result yet. */

import { and, eq } from 'drizzle-orm';
import { db } from '../client.ts';
import { runs } from '../schema.ts';

/** Whether the owner has handed over at least one job themselves (not a routine run). */
export async function hasHandedOver(userId: string): Promise<boolean> {
  const rows = await db
    .select({ id: runs.id })
    .from(runs)
    .where(and(eq(runs.userId, userId), eq(runs.source, 'hand_over')))
    .limit(1);
  return rows.length > 0;
}
