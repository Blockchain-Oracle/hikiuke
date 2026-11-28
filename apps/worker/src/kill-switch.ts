/**
 * The speed path for Stop: every in-flight run has an AbortController here, and a NOTIFY on the kill
 * channel aborts it at once (the model stream and any tool call honour the signal). The persisted
 * flags remain the enforcement; this only makes them instant.
 */

import { type KillNotice, NOTIFY_CHANNELS } from '@hikiuke/core/queues';
import { assertDatabaseConfigured } from '@hikiuke/db/client';
import pg from 'pg';

const RECONNECT_DELAY_MS = 2_000;

interface Entry {
  readonly userId: string;
  readonly controller: AbortController;
}

export class KillSwitch {
  private readonly active = new Map<string, Entry>();
  private client: pg.Client | null = null;
  private closed = false;

  register(runId: string, userId: string): AbortController {
    const controller = new AbortController();
    this.active.set(runId, { userId, controller });
    return controller;
  }

  unregister(runId: string): void {
    this.active.delete(runId);
  }

  abort(notice: KillNotice): number {
    let aborted = 0;
    for (const [runId, entry] of this.active) {
      if (entry.userId !== notice.userId) continue;
      if (notice.runId && notice.runId !== runId) continue;
      entry.controller.abort(new Error('Stopped by the owner'));
      aborted += 1;
    }
    return aborted;
  }

  abortAll(): void {
    for (const entry of this.active.values())
      entry.controller.abort(new Error('Worker shutting down'));
  }

  async listen(): Promise<void> {
    assertDatabaseConfigured();
    const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
    client.on('notification', (message) => {
      if (message.channel !== NOTIFY_CHANNELS.kill || !message.payload) return;
      const notice = JSON.parse(message.payload) as KillNotice;
      const aborted = this.abort(notice);
      if (aborted > 0) console.info(`[kill] aborted ${aborted} run(s) for ${notice.userId}`);
    });
    client.on('error', (error) => {
      console.error('[kill] listener error', error.message);
      this.reconnect();
    });
    await client.connect();
    await client.query(`LISTEN ${NOTIFY_CHANNELS.kill}`);
    this.client = client;
  }

  private reconnect(): void {
    if (this.closed) return;
    this.client?.end().catch(() => {});
    this.client = null;
    setTimeout(() => {
      this.listen().catch((error) => {
        console.error('[kill] reconnect failed', error.message);
        this.reconnect();
      });
    }, RECONNECT_DELAY_MS);
  }

  async close(): Promise<void> {
    this.closed = true;
    await this.client?.end();
  }
}
