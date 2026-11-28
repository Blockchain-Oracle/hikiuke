/**
 * One LISTEN connection per web process, fanned out to every open event stream of the same user.
 * NOTIFY carries only `{ userId, runId, seq }`; screens refetch rows, so a missed message is harmless.
 */

import 'server-only';

import { NOTIFY_CHANNELS, type RunEventNotice } from '@hikiuke/core/queues';
import pg from 'pg';

type Listener = (notice: RunEventNotice) => void;

const RECONNECT_DELAY_MS = 2_000;

class LiveHub {
  private readonly listeners = new Map<string, Set<Listener>>();
  private connecting: Promise<void> | null = null;

  subscribe(userId: string, listener: Listener): () => void {
    void this.ensureConnected();
    const set = this.listeners.get(userId) ?? new Set();
    set.add(listener);
    this.listeners.set(userId, set);
    return () => {
      set.delete(listener);
      if (set.size === 0) this.listeners.delete(userId);
    };
  }

  private ensureConnected(): Promise<void> {
    this.connecting ??= this.connect().catch((error: unknown) => {
      console.error('[live] LISTEN failed', error instanceof Error ? error.message : error);
      this.connecting = null;
      setTimeout(() => void this.ensureConnected(), RECONNECT_DELAY_MS);
    });
    return this.connecting;
  }

  private async connect() {
    const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
    client.on('notification', (message) => {
      if (message.channel !== NOTIFY_CHANNELS.runEvents || !message.payload) return;
      const notice = JSON.parse(message.payload) as RunEventNotice;
      for (const listener of this.listeners.get(notice.userId) ?? []) listener(notice);
    });
    client.on('error', () => {
      this.connecting = null;
      client.end().catch(() => {});
      setTimeout(() => void this.ensureConnected(), RECONNECT_DELAY_MS);
    });
    await client.connect();
    await client.query(`LISTEN ${NOTIFY_CHANNELS.runEvents}`);
  }
}

// One hub per process, also across hot reloads in development.
const globalHub = globalThis as typeof globalThis & { __hikiukeLiveHub?: LiveHub };
globalHub.__hikiukeLiveHub ??= new LiveHub();
export const liveHub = globalHub.__hikiukeLiveHub;
