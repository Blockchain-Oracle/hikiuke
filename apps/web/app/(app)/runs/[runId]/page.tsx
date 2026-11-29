import { getRun } from '@hikiuke/db/queries/runs';
import { redirect } from 'next/navigation';
import { isUuid } from '@/lib/server/threads';
import { requireSession } from '@/lib/session';

/** A run lives in its thread now; old links (alerts, shared URLs) open that thread. */
export default async function RunPage({
  params,
  searchParams,
}: {
  params: Promise<{ runId: string }>;
  searchParams: Promise<Record<string, string>>;
}) {
  const session = await requireSession();
  const [{ runId }, search] = await Promise.all([params, searchParams]);
  const run = isUuid(runId) ? await getRun(session.user.id, runId) : null;
  if (!run?.threadId) redirect('/home');
  const item = search.item ? `?item=${encodeURIComponent(search.item)}` : '';
  redirect(`/t/${run.threadId}${item}`);
}
