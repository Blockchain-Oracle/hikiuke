import { getRun } from '@hikiuke/db/queries/runs';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError, readBody, withUser } from '@/lib/api';
import { relayFetch } from '@/lib/server/relay';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f-]{36}$/;

async function ownRun(userId: string, runId: string) {
  return UUID.test(runId) ? getRun(userId, runId) : null;
}

/** The run's hosted browser, live: newest frames as server-sent events (owner only). */
export const GET = withUser<{ runId: string }>(async ({ userId, params, request }) => {
  if (!(await ownRun(userId, params.runId))) return apiError(404, 'not_found', 'Run not found.');
  const upstream = await relayFetch(`/live/${params.runId}`, { signal: request.signal }).catch(
    () => null,
  );
  if (!upstream?.ok || !upstream.body) {
    return apiError(503, 'relay_unavailable', 'The live view is not reachable right now.');
  }
  return new Response(upstream.body, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
});

const inputSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('take_over') }),
  z.object({ action: z.literal('hand_back') }),
  z.object({
    action: z.literal('click'),
    x: z.number().min(0).max(4000),
    y: z.number().min(0).max(4000),
  }),
  z.object({ action: z.literal('type'), text: z.string().min(1).max(2000) }),
  z.object({
    action: z.literal('key'),
    key: z.enum(['Enter', 'Tab', 'Backspace', 'Escape', 'ArrowDown', 'ArrowUp']),
  }),
  z.object({ action: z.literal('scroll'), deltaY: z.number().min(-3000).max(3000) }),
]);

/** Take over, hand back, and the owner's own clicks and typing while in control. */
export const POST = withUser<{ runId: string }>(async ({ userId, params, request }) => {
  if (!(await ownRun(userId, params.runId))) return apiError(404, 'not_found', 'Run not found.');
  const body = await readBody(request, inputSchema);
  if (!body.ok) return body.response;
  const input = body.data;
  const upstream =
    input.action === 'take_over' || input.action === 'hand_back'
      ? await relayFetch(`/live/${params.runId}/control`, {
          method: 'POST',
          body: JSON.stringify({ controller: input.action === 'take_over' ? 'owner' : 'agent' }),
        })
      : await relayFetch(`/live/${params.runId}/input`, {
          method: 'POST',
          body: JSON.stringify({
            event:
              input.action === 'click'
                ? { type: 'click', x: input.x, y: input.y }
                : input.action === 'type'
                  ? { type: 'type', text: input.text }
                  : input.action === 'key'
                    ? { type: 'key', key: input.key }
                    : { type: 'scroll', deltaY: input.deltaY },
          }),
        });
  if (upstream.status === 409) {
    return apiError(409, 'not_in_control', 'Take over first, or the browser has closed.');
  }
  return NextResponse.json({ ok: upstream.ok });
});
