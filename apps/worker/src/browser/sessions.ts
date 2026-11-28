/**
 * Hosted browsers held by this worker, one per run. Each streams screencast frames to whoever is
 * watching (the live relay), saves a frame per step for Replay, knows who is in control, and is
 * released when the run ends or is stopped.
 */

import type { NavigationCheck } from '@hikiuke/agent/context';
import { appendEvents } from '@hikiuke/db/queries/events';
import { markResourceReleased, recordResource } from '@hikiuke/db/queries/resources';
import {
  type HostedBrowser,
  isSolariConfigured,
  openHostedBrowser,
  releaseHostedBrowser,
} from '@hikiuke/integrations/solari';
import { frameKey, putObject } from '@hikiuke/integrations/storage';
import type { CDPSession, Page } from 'playwright-core';

const SCREENCAST = {
  format: 'jpeg',
  quality: 55,
  maxWidth: 1280,
  maxHeight: 800,
  everyNthFrame: 1,
} as const;
/** At most 4 frames a second reach watchers; slow phones get only the newest frame. */
const MIN_FRAME_INTERVAL_MS = 250;
const STEP_FRAME_QUALITY = 60;
/** Only page loads are paused for the guard; images, scripts and styles pass untouched. */
const NAVIGATION_PATTERNS = [
  { urlPattern: '*', resourceType: 'Document', requestStage: 'Request' },
] as const;

interface PausedRequest {
  readonly requestId: string;
  readonly frameId: string;
  readonly request: { readonly url: string };
}

export type Controller = 'agent' | 'owner';

export interface LiveFrame {
  readonly seq: number;
  readonly jpeg: string;
  readonly url: string;
  readonly controller: Controller;
}

type Watcher = (frame: LiveFrame) => void;

interface Entry {
  readonly runId: string;
  readonly userId: string;
  readonly hosted: HostedBrowser;
  cdp: CDPSession | null;
  controller: Controller;
  latest: LiveFrame | null;
  lastSentAt: number;
  seq: number;
  readonly watchers: Set<Watcher>;
  guarded: boolean;
  blocked: string | null;
}

class BrowserSessions {
  private readonly entries = new Map<string, Entry>();
  private readonly opening = new Map<string, Promise<Entry>>();
  private readonly guards = new Map<string, NavigationCheck>();

  available(): boolean {
    return isSolariConfigured();
  }

  async page(runId: string, userId: string): Promise<Page> {
    return (await this.entry(runId, userId)).hosted.page;
  }

  controller(runId: string): Controller {
    return this.entries.get(runId)?.controller ?? 'agent';
  }

  isOpen(runId: string): boolean {
    return this.entries.has(runId);
  }

  private async entry(runId: string, userId: string): Promise<Entry> {
    const existing = this.entries.get(runId);
    if (existing) return existing;
    const pending = this.opening.get(runId);
    if (pending) return pending;
    const opening = this.open(runId, userId).finally(() => this.opening.delete(runId));
    this.opening.set(runId, opening);
    return opening;
  }

  private async open(runId: string, userId: string): Promise<Entry> {
    const hosted = await openHostedBrowser({ runId, userId });
    await recordResource({ runId, userId, kind: 'browser', externalId: hosted.sessionId });
    const entry: Entry = {
      runId,
      userId,
      hosted,
      cdp: null,
      controller: 'agent',
      latest: null,
      lastSentAt: 0,
      seq: 0,
      watchers: new Set(),
      guarded: false,
      blocked: null,
    };
    this.entries.set(runId, entry);
    await appendEvents({ id: runId, userId }, [
      { kind: 'session', payload: { status: 'opened', text: 'Opened a hosted browser (Solari)' } },
    ]);
    await this.startScreencast(entry);
    await this.startGuard(entry);
    return entry;
  }

  /** The run's check for page loads. Applies now if the browser is open, else when it opens. */
  guard(runId: string, check: NavigationCheck): void {
    this.guards.set(runId, check);
    const entry = this.entries.get(runId);
    if (entry) void this.startGuard(entry);
  }

  takeBlocked(runId: string): string | null {
    const entry = this.entries.get(runId);
    if (!entry?.blocked) return null;
    const blocked = entry.blocked;
    entry.blocked = null;
    return blocked;
  }

  /**
   * Pauses every page load (main page and frames) until the run's check allows it, so a click,
   * redirect, form post or script can't take the browser where the agent may not go. While the
   * owner has taken over, their own navigation isn't checked.
   */
  private async startGuard(entry: Entry) {
    if (entry.guarded || !entry.cdp || !this.guards.has(entry.runId)) return;
    entry.guarded = true;
    const cdp = entry.cdp;
    const tree = (await cdp.send('Page.getFrameTree')) as { frameTree: { frame: { id: string } } };
    const mainFrameId = tree.frameTree.frame.id;
    cdp.on('Fetch.requestPaused', (paused: PausedRequest) => {
      const check = this.guards.get(entry.runId);
      const refusal =
        entry.controller === 'owner' || !check
          ? null
          : check(paused.request.url, paused.frameId === mainFrameId);
      if (!refusal) {
        void cdp.send('Fetch.continueRequest', { requestId: paused.requestId }).catch(() => {});
        return;
      }
      entry.blocked = refusal;
      void cdp
        .send('Fetch.failRequest', { requestId: paused.requestId, errorReason: 'BlockedByClient' })
        .catch(() => {});
      void appendEvents({ id: entry.runId, userId: entry.userId }, [
        {
          kind: 'session',
          payload: { status: 'blocked', text: `Stopped a page load. ${refusal}` },
        },
      ]).catch(() => {});
    });
    await cdp.send('Fetch.enable', { patterns: [...NAVIGATION_PATTERNS] });
  }

  private async startScreencast(entry: Entry) {
    const cdp = await entry.hosted.context.newCDPSession(entry.hosted.page);
    entry.cdp = cdp;
    cdp.on('Page.screencastFrame', (frame: { sessionId: number; data: string }) => {
      void cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => {});
      entry.seq += 1;
      entry.latest = {
        seq: entry.seq,
        jpeg: frame.data,
        url: entry.hosted.page.url(),
        controller: entry.controller,
      };
      const now = Date.now();
      if (now - entry.lastSentAt < MIN_FRAME_INTERVAL_MS) return;
      entry.lastSentAt = now;
      for (const watcher of entry.watchers) watcher(entry.latest);
    });
    await cdp.send('Page.startScreencast', SCREENCAST);
  }

  /** Live relay: the newest frame now, then each new one. Returns an unsubscribe function. */
  watch(runId: string, watcher: Watcher): (() => void) | null {
    const entry = this.entries.get(runId);
    if (!entry) return null;
    entry.watchers.add(watcher);
    if (entry.latest) watcher({ ...entry.latest, controller: entry.controller });
    return () => entry.watchers.delete(watcher);
  }

  /** Saves the page as a Replay frame and records the step with it. */
  async captureStep(runId: string, userId: string, text: string): Promise<void> {
    const entry = this.entries.get(runId);
    if (!entry) return;
    const shot = await entry.hosted.page
      .screenshot({ type: 'jpeg', quality: STEP_FRAME_QUALITY })
      .catch(() => null);
    let key: string | null = null;
    if (shot) {
      key = frameKey(runId, Date.now());
      await putObject(key, shot, 'image/jpeg').catch(() => {
        key = null;
      });
    }
    await appendEvents({ id: runId, userId }, [
      { kind: 'session', payload: { text, url: entry.hosted.page.url(), frame: key } },
    ]);
  }

  async setController(runId: string, controller: Controller): Promise<boolean> {
    const entry = this.entries.get(runId);
    if (!entry) return false;
    entry.controller = controller;
    await appendEvents({ id: runId, userId: entry.userId }, [
      {
        kind: 'session',
        payload: {
          status: controller === 'owner' ? 'owner_in_control' : 'agent_in_control',
          text:
            controller === 'owner' ? 'You took over the browser' : 'You handed the browser back',
        },
      },
    ]);
    if (entry.latest)
      for (const watcher of entry.watchers) watcher({ ...entry.latest, controller });
    return true;
  }

  /** Input from the owner while they have control (clicks, typing, keys, scrolling). */
  async input(
    runId: string,
    event:
      | { type: 'click'; x: number; y: number }
      | { type: 'type'; text: string }
      | { type: 'key'; key: string }
      | { type: 'scroll'; deltaY: number },
  ): Promise<boolean> {
    const entry = this.entries.get(runId);
    if (entry?.controller !== 'owner') return false;
    const page = entry.hosted.page;
    if (event.type === 'click') await page.mouse.click(event.x, event.y);
    if (event.type === 'type') await page.keyboard.insertText(event.text);
    if (event.type === 'key') await page.keyboard.press(event.key);
    if (event.type === 'scroll') await page.mouse.wheel(0, event.deltaY);
    return true;
  }

  async release(runId: string): Promise<void> {
    const entry = this.entries.get(runId);
    this.guards.delete(runId);
    if (!entry) return;
    this.entries.delete(runId);
    for (const watcher of entry.watchers) entry.watchers.delete(watcher);
    await entry.cdp?.send('Page.stopScreencast').catch(() => {});
    await entry.hosted.browser.close().catch(() => {});
    await releaseHostedBrowser(entry.hosted.sessionId).catch((error: unknown) => {
      console.warn('[browser] release failed', error instanceof Error ? error.message : error);
    });
    await markResourceReleased(runId, entry.hosted.sessionId);
    await appendEvents({ id: runId, userId: entry.userId }, [
      { kind: 'session', payload: { status: 'closed', text: 'Closed the hosted browser' } },
    ]);
  }

  async releaseAll(): Promise<void> {
    await Promise.all([...this.entries.keys()].map((runId) => this.release(runId)));
  }
}

export const browserSessions = new BrowserSessions();
