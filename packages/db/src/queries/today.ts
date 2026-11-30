/** What the Today rail needs beyond decisions (messenger.md §6): recent outcomes and filed mail. */

import { and, desc, eq, gte, isNotNull, isNull, sql } from 'drizzle-orm';
import { db } from '../client.ts';
import { mailItems, runs, threads } from '../schema.ts';

const RECENT_DONE_LIMIT = 4;

export async function recentOutcomes(userId: string, since: Date) {
  // Archived threads (filed noise, tucked-away work) don't count as what happened while away.
  const counts = await db
    .select({ status: runs.status, count: sql<number>`count(*)::int` })
    .from(runs)
    .innerJoin(threads, eq(threads.id, runs.threadId))
    .where(and(eq(runs.userId, userId), gte(runs.endedAt, since), isNull(threads.archivedAt)))
    .groupBy(runs.status);
  const done = await db
    .select({
      runId: runs.id,
      threadId: runs.threadId,
      title: threads.title,
      avatar: threads.avatar,
      summary: runs.summary,
      endedAt: runs.endedAt,
    })
    .from(runs)
    .innerJoin(threads, eq(threads.id, runs.threadId))
    .where(
      and(
        eq(runs.userId, userId),
        eq(runs.status, 'succeeded'),
        gte(runs.endedAt, since),
        isNotNull(runs.summary),
        isNull(threads.archivedAt),
      ),
    )
    .orderBy(desc(runs.endedAt))
    .limit(RECENT_DONE_LIMIT);
  return { counts, done };
}

export async function filedSince(userId: string, since: Date) {
  return db
    .select({ category: mailItems.category, count: sql<number>`count(*)::int` })
    .from(mailItems)
    .where(
      and(
        eq(mailItems.userId, userId),
        eq(mailItems.bucket, 'filed'),
        gte(mailItems.receivedAt, since),
      ),
    )
    .groupBy(mailItems.category);
}
