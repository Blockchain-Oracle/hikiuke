/** What a run produced, with a link to where it lives (a Gmail thread, a Drive file, a PR). */

import { asc, eq } from 'drizzle-orm';
import { db } from '../client.ts';
import { results } from '../schema.ts';

export async function insertResult(values: typeof results.$inferInsert) {
  const [row] = await db.insert(results).values(values).returning();
  return row;
}

export async function listRunResults(runId: string) {
  return db.select().from(results).where(eq(results.runId, runId)).orderBy(asc(results.createdAt));
}
