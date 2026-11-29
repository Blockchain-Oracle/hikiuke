import { ensureAgentThread } from '@hikiuke/db/queries/threads';
import type { Metadata } from 'next';
import { ThreadPage } from '@/lib/server/thread-page';
import { requireSession } from '@/lib/session';

export const metadata: Metadata = { title: 'Threads' };

/** The thread list as its own screen on a phone; on wider screens it shows the agent thread beside it. */
export default async function ChatsPage() {
  const session = await requireSession();
  const thread = await ensureAgentThread(session.user.id);
  return <ThreadPage userId={session.user.id} threadId={thread.id} />;
}
