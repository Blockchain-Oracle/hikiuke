/**
 * Solari hosted browsers (integrations/solari.md): a real Chromium per run, driven over CDP with
 * playwright-core. The CDP endpoint is a credential: it never leaves the worker.
 */

import { Solari } from '@solarisdk/browser';
import { type Browser, type BrowserContext, chromium, type Page } from 'playwright-core';

const SOLARI_API = 'https://api.getsolari.com';
/** How long Solari keeps a session alive without us: long enough for an approval round trip. */
const SESSION_TIMEOUT_MS = 60 * 60 * 1000;
const VIEWPORT = { width: 1280, height: 800 };

let client: Solari | null = null;

export function isSolariConfigured(): boolean {
  return Boolean(process.env.SOLARI_API_KEY);
}

function solari(): Solari {
  if (!process.env.SOLARI_API_KEY)
    throw new Error('SOLARI_API_KEY is not set: hosted browsers are off.');
  client ??= new Solari({ apiKey: process.env.SOLARI_API_KEY, baseUrl: SOLARI_API });
  return client;
}

export interface HostedBrowser {
  readonly sessionId: string;
  readonly browser: Browser;
  readonly context: BrowserContext;
  readonly page: Page;
}

export async function openHostedBrowser(meta: {
  runId: string;
  userId: string;
}): Promise<HostedBrowser> {
  const session = await solari().sessions.create({
    sessionTimeoutMs: SESSION_TIMEOUT_MS,
    // Tags let a restarted worker find and release sessions it lost track of.
    userMetadata: { runId: meta.runId, userId: meta.userId, app: 'hikiuke' },
  });
  const browser = await chromium.connectOverCDP(session.cdpEndpoint);
  const context = browser.contexts()[0] ?? (await browser.newContext());
  const page = context.pages()[0] ?? (await context.newPage());
  await page.setViewportSize(VIEWPORT);
  return { sessionId: session.id, browser, context, page };
}

export async function releaseHostedBrowser(sessionId: string): Promise<void> {
  await solari().sessions.releaseAndWait(sessionId);
}
