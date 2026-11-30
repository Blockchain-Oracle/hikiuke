/**
 * The agent thread's one quiet line about filed mail (messenger.md §9): a single note per day,
 * updated as mail is filed, never a notification.
 */

import 'server-only';

import { instantToLocal, localToInstant } from '@hikiuke/core/zoned-time';
import { findAgentNote, insertAgentNote, updateAgentNote } from '@hikiuke/db/queries/notes';
import { getSettings } from '@hikiuke/db/queries/settings';

/** The note keeps the latest few so it stays short; the count covers all of them. */
const FILED_LIST_MAX = 40;

interface FiledEntry {
  subject: string;
  from: string | null;
  category: string;
  reason: string;
}

function sentence(count: number): string {
  return count === 1
    ? 'I filed 1 email today without bothering you.'
    : `I filed ${count} emails today without bothering you.`;
}

export async function noteFiledMail(userId: string, entry: FiledEntry) {
  const timeZone = (await getSettings(userId))?.timezone ?? 'UTC';
  const today = instantToLocal(new Date(), timeZone).slice(0, 10);
  const since = localToInstant(`${today}T00:00`, timeZone);
  const existing = await findAgentNote(userId, 'filed', since);
  if (!existing) {
    await insertAgentNote({
      userId,
      kind: 'filed',
      body: sentence(1),
      data: { count: 1, items: [entry] },
    });
    return;
  }
  const items = [entry, ...((existing.data.items as FiledEntry[] | undefined) ?? [])].slice(
    0,
    FILED_LIST_MAX,
  );
  const count = Number(existing.data.count ?? items.length - 1) + 1;
  await updateAgentNote(userId, existing.id, { body: sentence(count), data: { count, items } });
}
