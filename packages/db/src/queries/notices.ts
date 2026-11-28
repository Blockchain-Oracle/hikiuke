/** FYI items in Needs you: flagged instructions, reconnect requests, failures. */

import { and, desc, eq } from 'drizzle-orm';
import { db } from '../client.ts';
import { notices } from '../schema.ts';

export async function insertNotice(values: typeof notices.$inferInsert) {
  const [row] = await db.insert(notices).values(values).returning();
  return row;
}

export async function listOpenNotices(userId: string) {
  return db
    .select()
    .from(notices)
    .where(and(eq(notices.userId, userId), eq(notices.status, 'open')))
    .orderBy(desc(notices.createdAt))
    .limit(100);
}

export async function dismissNotice(userId: string, noticeId: string) {
  const [row] = await db
    .update(notices)
    .set({ status: 'dismissed' })
    .where(and(eq(notices.userId, userId), eq(notices.id, noticeId)))
    .returning();
  return row ?? null;
}
