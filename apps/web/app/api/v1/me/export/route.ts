import { listAgentNotes } from '@hikiuke/db/queries/notes';
import { listThreads } from '@hikiuke/db/queries/threads';
import { NextResponse } from 'next/server';
import { withUser } from '@/lib/api';
import { loadThreadDetail } from '@/lib/server/threads';

/** "Download what's here": every thread with its jobs, steps and decisions, as one JSON file. */
export const GET = withUser(async ({ userId }) => {
  const [rows, notes] = await Promise.all([listThreads(userId), listAgentNotes(userId)]);
  const threads = await Promise.all(rows.map((row) => loadThreadDetail(userId, row.id)));
  const body = JSON.stringify(
    { exportedAt: new Date().toISOString(), notes, threads: threads.filter(Boolean) },
    null,
    2,
  );
  return new NextResponse(body, {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="hikiuke-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  });
});
