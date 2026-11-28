import { modelProvider } from '@hikiuke/agent/model';
import { getControls } from '@hikiuke/db/queries/controls';
import { getDailyUsage } from '@hikiuke/db/queries/owner';
import { createRun, listRuns } from '@hikiuke/db/queries/runs';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError, readBody, withUser } from '@/lib/api';
import { advance } from '@/lib/server/queue';

const REQUEST_MAX_CHARS = 4_000;
const SUMMARY_MAX_CHARS = 90;

const handOverSchema = z.object({ request: z.string().trim().min(3).max(REQUEST_MAX_CHARS) });

function triggerSummary(request: string): string {
  const firstLine = request.split('\n')[0] ?? request;
  return firstLine.length > SUMMARY_MAX_CHARS
    ? `${firstLine.slice(0, SUMMARY_MAX_CHARS - 1)}…`
    : firstLine;
}

export const GET = withUser(async ({ userId, request }) => {
  const before = new URL(request.url).searchParams.get('before');
  const runs = await listRuns(userId, before ? new Date(before) : undefined);
  return NextResponse.json({ runs });
});

/** Hand it over: record the run and queue it. The worker picks it up within a second or two. */
export const POST = withUser(async ({ userId, request }) => {
  const body = await readBody(request, handOverSchema);
  if (!body.ok) return body.response;

  const [controls, usage] = await Promise.all([getControls(userId), getDailyUsage(userId)]);
  if (controls.stopped) {
    return apiError(409, 'stopped_everything', 'Everything is stopped. Resume to hand over a job.');
  }
  if (!modelProvider()) {
    return apiError(
      503,
      'no_model',
      'No model key is set on this server, so the agent cannot run.',
    );
  }
  if (usage.runs >= usage.runLimit) {
    return apiError(
      429,
      'daily_run_limit',
      `You have handed over ${usage.runLimit} jobs today, the daily limit.`,
    );
  }

  const run = await createRun({
    userId,
    source: 'hand_over',
    request: body.data.request,
    triggerSummary: triggerSummary(body.data.request),
  });
  await advance(run.id);
  return NextResponse.json({ run: { id: run.id, status: run.status } }, { status: 201 });
});
