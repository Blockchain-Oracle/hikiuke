/** ask_owner: the agent asking for something only the owner knows. */

import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import { db } from '../client.ts';
import { questions, runs } from '../schema.ts';

export async function insertQuestion(values: typeof questions.$inferInsert) {
  const [row] = await db.insert(questions).values(values).returning();
  return row;
}

export async function answerQuestion(userId: string, questionId: string, answer: string) {
  const [row] = await db
    .update(questions)
    .set({ answer, status: 'answered', answeredAt: new Date() })
    .where(
      and(eq(questions.userId, userId), eq(questions.id, questionId), eq(questions.status, 'open')),
    )
    .returning();
  return row ?? null;
}

export async function listRunQuestions(runId: string) {
  return db
    .select()
    .from(questions)
    .where(eq(questions.runId, runId))
    .orderBy(asc(questions.createdAt));
}

export async function listUndeliveredAnswers(runId: string) {
  return db
    .select()
    .from(questions)
    .where(
      and(
        eq(questions.runId, runId),
        isNull(questions.deliveredAt),
        eq(questions.status, 'answered'),
      ),
    );
}

export async function markQuestionsDelivered(ids: readonly string[]) {
  for (const id of ids) {
    await db.update(questions).set({ deliveredAt: new Date() }).where(eq(questions.id, id));
  }
}

export async function expireOpenQuestions(runId: string) {
  return db
    .update(questions)
    .set({ status: 'expired' })
    .where(and(eq(questions.runId, runId), eq(questions.status, 'open')))
    .returning({ id: questions.id });
}

export async function listOpenQuestionsForUser(userId: string) {
  return db
    .select({ question: questions, run: { id: runs.id, triggerSummary: runs.triggerSummary } })
    .from(questions)
    .innerJoin(runs, eq(runs.id, questions.runId))
    .where(and(eq(questions.userId, userId), eq(questions.status, 'open')))
    .orderBy(desc(questions.createdAt));
}
