import { ensureAgentThread } from '@hikiuke/db/queries/threads';
import { needsWelcome } from '@hikiuke/db/queries/welcome';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ThreadPage } from '@/lib/server/thread-page';
import { requireSession } from '@/lib/session';

export const metadata: Metadata = { title: 'Hikiuke' };

/** Home is the agent's own thread (messenger.md §3), with your day on the right. */
export default async function HomePage() {
  const session = await requireSession();
  const userId = session.user.id;
  // A brand-new account gets the welcome steps first; anyone who has started goes straight in.
  if (await needsWelcome(userId)) redirect('/welcome');
  const thread = await ensureAgentThread(userId);
  return <ThreadPage userId={userId} threadId={thread.id} />;
}
