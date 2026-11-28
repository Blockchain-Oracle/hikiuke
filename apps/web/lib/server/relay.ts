/** Talking to the worker's live relay, which is only reachable inside the deployment. */

import 'server-only';

import { relaySecret } from '@hikiuke/agent/hash';

const LOCAL_RELAY = 'http://127.0.0.1:3100';

export function relayFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const base = process.env.WORKER_LIVE_URL ?? LOCAL_RELAY;
  const headers = new Headers(init.headers);
  headers.set('x-hikiuke-relay', relaySecret());
  if (init.body) headers.set('Content-Type', 'application/json');
  return fetch(`${base}${path}`, { ...init, headers });
}
