/** Remote things a run holds (Solari browsers now; desktops and sandboxes later) so Stop can release them. */

import { and, eq, isNull } from 'drizzle-orm';
import { db } from '../client.ts';
import { runResources } from '../schema.ts';

export async function recordResource(values: {
  runId: string;
  userId: string;
  kind: 'browser' | 'desktop' | 'sandbox';
  externalId: string;
}) {
  const [row] = await db.insert(runResources).values(values).returning();
  return row;
}

export async function markResourceReleased(runId: string, externalId: string) {
  await db
    .update(runResources)
    .set({ releasedAt: new Date() })
    .where(and(eq(runResources.runId, runId), eq(runResources.externalId, externalId)));
}

export async function listUnreleasedResources(runId: string) {
  return db
    .select()
    .from(runResources)
    .where(and(eq(runResources.runId, runId), isNull(runResources.releasedAt)));
}
