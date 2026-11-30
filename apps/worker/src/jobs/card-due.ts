/**
 * card.due: a card the owner accepted for later has come due (PLAN M7). A reminder becomes a
 * note in the Hikiuke chat and a push to their phone; a job starts its run. A card the owner
 * changed their mind about in the meantime (or that already ran) does nothing.
 */

import type { StoredCard } from '@hikiuke/core/suggestions';
import { getControls } from '@hikiuke/db/queries/controls';
import { getAgentNote, insertAgentNote, updateAgentNote } from '@hikiuke/db/queries/notes';
import { createRun } from '@hikiuke/db/queries/runs';
import { enqueueAdvance } from '@hikiuke/db/queue';
import type { PgBoss } from 'pg-boss';
import { notify } from '../notify.ts';

export interface CardDueJob {
  readonly userId: string;
  readonly noteId: string;
  readonly index: number;
}

export async function cardDue(job: CardDueJob, boss: PgBoss): Promise<void> {
  const note = await getAgentNote(job.userId, job.noteId);
  const cards = (note?.data.cards as StoredCard[] | undefined) ?? [];
  const card = cards[job.index];
  if (!note || !card) return;

  if (card.kind === 'reminder' && card.outcome.state === 'scheduled') {
    await insertAgentNote({
      userId: job.userId,
      kind: 'tell',
      body: `Reminder: ${card.text}`,
      data: { fromNoteId: job.noteId },
    });
    await notify({
      userId: job.userId,
      kind: 'reminder',
      tag: `reminder-${job.noteId}-${job.index}`,
      title: 'Reminder',
      body: card.text,
      url: '/chats',
    });
    return;
  }

  if (card.kind === 'job' && card.outcome.state === 'planned') {
    if ((await getControls(job.userId)).stopped) return;
    const run = await createRun({
      userId: job.userId,
      source: 'suggestion',
      request: card.request,
      triggerSummary: card.title,
    });
    const next = cards.map((c, i) =>
      i === job.index
        ? { ...c, outcome: { state: 'started' as const, threadId: run.threadId } }
        : c,
    );
    await updateAgentNote(job.userId, job.noteId, { data: { ...note.data, cards: next } });
    await enqueueAdvance(boss, run.id);
  }
}
