/**
 * The live relay (plan §2, Realtime): a small HTTP server inside the deployment. It streams the
 * newest screencast frame of a run's browser as server-sent events and accepts the owner's input
 * while they have control. Only the web app talks to it, after checking the signed-in owner.
 */

import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { relaySecret } from '@hikiuke/agent/hash';
import { LIVE_STREAM_PING_MS } from '@hikiuke/core/constants';
import { browserSessions } from './browser/sessions.ts';

const DEFAULT_PORT = 3100;
const MAX_BODY_BYTES = 16 * 1024;
const ROUTE = /^\/live\/([0-9a-f-]{36})(\/(control|input|state))?$/;

function readJson(request: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) reject(new Error('Body too large'));
      else chunks.push(chunk);
    });
    request.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch (error) {
        reject(error);
      }
    });
  });
}

function json(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(body));
}

function stream(runId: string, request: IncomingMessage, response: ServerResponse) {
  response.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  response.write('retry: 2000\n: live\n\n');
  const unsubscribe = browserSessions.watch(runId, (frame) => {
    response.write(`event: frame\ndata: ${JSON.stringify(frame)}\n\n`);
  });
  if (!unsubscribe) response.write('event: closed\ndata: {}\n\n');
  const ping = setInterval(() => response.write(': ping\n\n'), LIVE_STREAM_PING_MS);
  request.on('close', () => {
    clearInterval(ping);
    unsubscribe?.();
  });
}

export function startLiveServer(): void {
  const secret = relaySecret();
  const server = createServer(async (request, response) => {
    if (request.headers['x-hikiuke-relay'] !== secret)
      return json(response, 401, { error: 'unauthorised' });
    const match = ROUTE.exec(new URL(request.url ?? '/', 'http://relay').pathname);
    if (!match) return json(response, 404, { error: 'not found' });
    const runId = match[1] as string;
    const action = match[3];
    try {
      if (!action && request.method === 'GET') return stream(runId, request, response);
      if (action === 'state') {
        return json(response, 200, {
          open: browserSessions.isOpen(runId),
          controller: browserSessions.controller(runId),
        });
      }
      const body = await readJson(request);
      if (action === 'control') {
        const ok = await browserSessions.setController(
          runId,
          body.controller === 'owner' ? 'owner' : 'agent',
        );
        return json(response, ok ? 200 : 409, { ok });
      }
      if (action === 'input') {
        const ok = await browserSessions.input(
          runId,
          body.event as Parameters<typeof browserSessions.input>[1],
        );
        return json(response, ok ? 200 : 409, { ok });
      }
      return json(response, 405, { error: 'method not allowed' });
    } catch (error) {
      return json(response, 400, { error: error instanceof Error ? error.message : 'bad request' });
    }
  });
  const port = Number(process.env.WORKER_LIVE_PORT ?? DEFAULT_PORT);
  server.listen(port, () => console.info(`[live] relay on :${port}`));
}
