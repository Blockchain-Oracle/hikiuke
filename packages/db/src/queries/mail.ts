/** Mail the inbox routine looked at, and what it decided (messenger.md §9). */

import { and, eq } from 'drizzle-orm';
import { db } from '../client.ts';
import { type MailBucket, mailItems } from '../schema.ts';

/** Records one email's decision. Returns null if this message was already triaged (a redelivery). */
export async function insertMailItem(values: {
  userId: string;
  connectionId: string | null;
  messageId: string;
  threadRef: string | null;
  fromName: string | null;
  fromAddress: string | null;
  subject: string;
  bucket: MailBucket;
  category: string;
  reason: string;
  decidedBy: string;
}) {
  const [row] = await db.insert(mailItems).values(values).onConflictDoNothing().returning();
  return row ?? null;
}

export async function setMailItemRun(userId: string, mailItemId: string, runId: string) {
  await db
    .update(mailItems)
    .set({ runId })
    .where(and(eq(mailItems.userId, userId), eq(mailItems.id, mailItemId)));
}

/** "This needed me": moves a filed email up, so the owner can see why it was filed and correct it. */
export async function markMailNeeded(userId: string, mailItemId: string) {
  const [row] = await db
    .update(mailItems)
    .set({ bucket: 'needs_you', reason: 'You said this one needed you.' })
    .where(and(eq(mailItems.userId, userId), eq(mailItems.id, mailItemId)))
    .returning();
  return row ?? null;
}
