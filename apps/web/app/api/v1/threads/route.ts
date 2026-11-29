import { ensureAgentThread, listThreads } from '@hikiuke/db/queries/threads';
import { NextResponse } from 'next/server';
import { withUser } from '@/lib/api';
import { threadListView } from '@/lib/server/threads';

/** The thread list; `?archived=1` for archived threads. The agent thread is created on first visit. */
export const GET = withUser(async ({ userId, request }) => {
  const archived = new URL(request.url).searchParams.get('archived') === '1';
  if (!archived) await ensureAgentThread(userId);
  const rows = await listThreads(userId, { archived });
  return NextResponse.json({ threads: rows.map(threadListView) });
});
