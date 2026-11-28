import { SSE_HEARTBEAT_MS } from '@hikiuke/core/constants';
import { apiError } from '@/lib/api';
import { auth } from '@/lib/auth';
import { liveHub } from '@/lib/server/live-hub';

export const dynamic = 'force-dynamic';

/**
 * The signed-in user's live stream: one `run` event per committed step, with `{ runId, seq }`.
 * Clients refetch what changed. Heartbeats keep proxies from closing an idle stream.
 */
export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return apiError(401, 'signed_out', 'Sign in to continue.');
  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };
      send('retry: 3000\n: connected\n\n');
      const unsubscribe = liveHub.subscribe(session.user.id, (notice) => {
        send(`id: ${notice.runId}:${notice.seq}\nevent: run\ndata: ${JSON.stringify(notice)}\n\n`);
      });
      const heartbeat = setInterval(() => send(': ping\n\n'), SSE_HEARTBEAT_MS);
      cleanup = () => {
        clearInterval(heartbeat);
        unsubscribe();
      };
      request.signal.addEventListener('abort', () => {
        cleanup();
        try {
          controller.close();
        } catch {}
      });
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
