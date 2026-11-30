/**
 * What the agent posts in its own thread (agent_notes) and what the owner writes to a working job
 * (run_notes). Both are user-scoped; the worker reads run notes by run id.
 */

import { and, asc, desc, eq, gte, isNull } from 'drizzle-orm';
import { db } from '../client.ts';
import { type AgentNoteKind, agentNotes, runNotes } from '../schema.ts';

/** The agent thread shows its latest notes; older ones load on scroll. */
const AGENT_NOTES_LIMIT = 60;

export type AgentNoteRow = typeof agentNotes.$inferSelect;

export async function insertAgentNote(values: {
  userId: string;
  kind: AgentNoteKind;
  body: string;
  data?: Record<string, unknown>;
  runId?: string | null;
  threadId?: string | null;
}): Promise<AgentNoteRow> {
  const [row] = await db.insert(agentNotes).values(values).returning();
  if (!row) throw new Error('Could not post the note');
  return row;
}

/** Oldest first, as the agent thread reads. */
export async function listAgentNotes(userId: string): Promise<AgentNoteRow[]> {
  const rows = await db
    .select()
    .from(agentNotes)
    .where(eq(agentNotes.userId, userId))
    .orderBy(desc(agentNotes.createdAt))
    .limit(AGENT_NOTES_LIMIT);
  return rows.reverse();
}

export async function findAgentNote(userId: string, kind: AgentNoteKind, since: Date) {
  const [row] = await db
    .select()
    .from(agentNotes)
    .where(
      and(
        eq(agentNotes.userId, userId),
        eq(agentNotes.kind, kind),
        gte(agentNotes.createdAt, since),
      ),
    )
    .orderBy(desc(agentNotes.createdAt))
    .limit(1);
  return row ?? null;
}

export async function updateAgentNote(
  userId: string,
  noteId: string,
  values: Partial<Pick<AgentNoteRow, 'body' | 'data' | 'doneAt'>>,
) {
  const [row] = await db
    .update(agentNotes)
    .set(values)
    .where(and(eq(agentNotes.userId, userId), eq(agentNotes.id, noteId)))
    .returning();
  return row ?? null;
}

export async function insertRunNote(values: { userId: string; runId: string; text: string }) {
  const [row] = await db.insert(runNotes).values(values).returning();
  if (!row) throw new Error('Could not pass the note on');
  return row;
}

/** Notes the agent hasn't read yet, in the order they were written. */
export async function listUndeliveredRunNotes(runId: string) {
  return db
    .select()
    .from(runNotes)
    .where(and(eq(runNotes.runId, runId), isNull(runNotes.deliveredAt)))
    .orderBy(asc(runNotes.createdAt));
}

export async function listRunNotes(runId: string) {
  return db
    .select()
    .from(runNotes)
    .where(eq(runNotes.runId, runId))
    .orderBy(asc(runNotes.createdAt));
}

export async function markRunNotesDelivered(ids: string[]) {
  if (ids.length === 0) return;
  for (const id of ids) {
    await db.update(runNotes).set({ deliveredAt: new Date() }).where(eq(runNotes.id, id));
  }
}

export async function getAgentNote(userId: string, noteId: string) {
  const [row] = await db
    .select()
    .from(agentNotes)
    .where(and(eq(agentNotes.userId, userId), eq(agentNotes.id, noteId)));
  return row ?? null;
}
