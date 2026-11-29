import { getThread } from '@hikiuke/db/queries/threads';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ThreadPage } from '@/lib/server/thread-page';
import { isUuid } from '@/lib/server/threads';
import { requireSession } from '@/lib/session';

type Params = { params: Promise<{ threadId: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const session = await requireSession();
  const { threadId } = await params;
  const thread = isUuid(threadId) ? await getThread(session.user.id, threadId) : null;
  return { title: thread?.title ?? 'Thread' };
}

export default async function ThreadRoute({ params }: Params) {
  const session = await requireSession();
  const { threadId } = await params;
  const thread = isUuid(threadId) ? await getThread(session.user.id, threadId) : null;
  if (thread?.kind === 'agent') redirect('/home');
  return <ThreadPage userId={session.user.id} threadId={threadId} />;
}
