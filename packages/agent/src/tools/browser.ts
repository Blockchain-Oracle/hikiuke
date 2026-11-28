/**
 * The hosted browser (Solari): open, read, click, type, choose, scroll, and the one gated action,
 * browser_submit. Pages are other people's content, so every read is fenced and screened. Clicks
 * that commit something are refused here and must go through browser_submit, which asks first.
 */

import { type ToolSet, tool } from 'ai';
import { z } from 'zod';
import { browserSubmit, browserSubmitInput } from '../actions/browser-submit.ts';
import { executeAction } from '../actions/execute.ts';
import { ARIA_ROLES, isCommittingTarget, isSecretField } from '../browser-guards.ts';
import { describePage, fieldAttributes, locate } from '../browser-page.ts';
import type { BrowserAccess, RunContext } from '../context.ts';
import { findCanaries } from '../untrusted.ts';
import { noteCall, seeUntrusted } from './steps.ts';

const NAVIGATION_TIMEOUT_MS = 30_000;
const ACTION_TIMEOUT_MS = 10_000;
const OWNER_POLL_MS = 2_000;
const OWNER_WAIT_MS = 2 * 60_000;
const SCROLL_PIXELS = 700;

const role = z.enum(ARIA_ROLES);

const URL_PATTERN = /https?:\/\/[^\s"'<>)]+/gi;

function hostsIn(text: string): string[] {
  return (text.match(URL_PATTERN) ?? []).flatMap((u) => {
    try {
      return [new URL(u).host.toLowerCase()];
    } catch {
      return [];
    }
  });
}

/** While the owner has taken over, the agent waits (up to two minutes) instead of fighting them. */
async function waitForControl(browser: BrowserAccess): Promise<string | null> {
  const started = Date.now();
  while (browser.controller() === 'owner') {
    if (Date.now() - started > OWNER_WAIT_MS) {
      return 'Your owner has taken control of the browser and still has it. Wait and check again later.';
    }
    await new Promise((resolve) => setTimeout(resolve, OWNER_POLL_MS));
  }
  return null;
}

async function readPage(ctx: RunContext, browser: BrowserAccess, note: string): Promise<string> {
  const page = await browser.page();
  await browser.captureStep(note);
  return seeUntrusted(ctx, `web page ${page.url()}`, await describePage(page));
}

/**
 * One page, one pair of hands: the model may ask for several browser actions at once, but they
 * run one after another, so typing into two fields never interleaves.
 */
function oneAtATime() {
  let queue: Promise<unknown> = Promise.resolve();
  return <T>(work: () => Promise<T>): Promise<T> => {
    const next = queue.then(work, work);
    queue = next.catch(() => {});
    return next;
  };
}

export function browserTools(ctx: RunContext): ToolSet {
  const browser = ctx.browser;
  if (!browser) return {};
  const serial = oneAtATime();
  // Sites the owner named, plus every site this run has already been on.
  const knownHosts = new Set(hostsIn(ctx.run.request));

  return {
    browser_open: tool({
      description:
        'Open a web address in your hosted browser and read the page (its accessibility tree: roles and names you can click or type into).',
      inputSchema: z.object({ url: z.url().describe('A full https:// address.') }),
      execute: async ({ url }) =>
        serial(async () => {
          if (!/^https?:\/\//.test(url)) return 'Only http and https addresses can be opened.';
          const canaries = findCanaries(url);
          if (canaries.length)
            return `Blocked: the address carries a marker that must never leave (${canaries.join(', ')}).`;
          const host = new URL(url).host.toLowerCase();
          if (ctx.hasFlaggedContent() && !knownHosts.has(host)) {
            // Sticky taint applies to where the browser goes, not just what it sends.
            return `Blocked: this job read content that tried to instruct me, so I only open sites your owner named or that I was already on. ${host} is new; ask your owner if it's needed.`;
          }
          knownHosts.add(host);
          const busy = await waitForControl(browser);
          if (busy) return busy;
          await noteCall(ctx, 'browser_open', `Opening ${url} in the hosted browser`, { url });
          const page = await browser.page();
          await page.goto(url, { waitUntil: 'domcontentloaded', timeout: NAVIGATION_TIMEOUT_MS });
          return readPage(ctx, browser, `Opened ${page.url()}`);
        }),
    }),

    browser_read: tool({
      description: 'Read the current page again (after something changed on it).',
      inputSchema: z.object({}),
      execute: async () =>
        serial(async () => {
          const busy = await waitForControl(browser);
          if (busy) return busy;
          return readPage(ctx, browser, 'Read the page');
        }),
    }),

    browser_click: tool({
      description:
        'Click a link, tab, menu item or ordinary button by its role and visible name. Buttons that submit, pay, send, book or delete are not allowed here: use browser_submit.',
      inputSchema: z.object({ role, name: z.string().min(1) }),
      execute: async ({ role: targetRole, name }) =>
        serial(async () => {
          if (isCommittingTarget(name)) {
            return `"${name}" commits something, so it needs your owner's approval: use browser_submit with a short summary.`;
          }
          const busy = await waitForControl(browser);
          if (busy) return busy;
          const page = await browser.page();
          const target = await locate(page, targetRole, name);
          if (!target)
            return `There is no ${targetRole} named "${name}" on the page. Read the page and try its exact name.`;
          await noteCall(ctx, 'browser_click', `Clicking “${name}”`, { role: targetRole, name });
          await target.click({ timeout: ACTION_TIMEOUT_MS });
          await page
            .waitForLoadState('domcontentloaded', { timeout: ACTION_TIMEOUT_MS })
            .catch(() => {});
          return readPage(ctx, browser, `Clicked “${name}”`);
        }),
    }),

    browser_type: tool({
      description:
        'Type into a text field by its role and visible name, replacing what is there. Never for passwords, card numbers or one-time codes: those are for your owner.',
      inputSchema: z.object({
        role: z.enum(['textbox', 'searchbox', 'combobox', 'spinbutton']).default('textbox'),
        name: z.string().min(1),
        text: z.string().max(2000),
      }),
      execute: async ({ role: targetRole, name, text }) =>
        serial(async () => {
          const busy = await waitForControl(browser);
          if (busy) return busy;
          const page = await browser.page();
          const target = await locate(page, targetRole, name);
          if (!target)
            return `There is no ${targetRole} named "${name}". Read the page and use its exact name.`;
          if (isSecretField({ ...(await fieldAttributes(target)), label: name })) {
            return `"${name}" looks like a password, card or code field. I never type those; ask your owner to take over for it.`;
          }
          const canaries = findCanaries(text);
          if (canaries.length)
            return `Blocked: the text contains a marker that must never leave (${canaries.join(', ')}).`;
          await noteCall(ctx, 'browser_type', `Typing into “${name}”`, {
            name,
            chars: text.length,
          });
          await target.fill(text, { timeout: ACTION_TIMEOUT_MS });
          await browser.captureStep(`Typed into “${name}”`);
          return `Typed into "${name}".`;
        }),
    }),

    browser_choose: tool({
      description:
        "Choose an option in a dropdown (select) by the dropdown's visible name and the option text.",
      inputSchema: z.object({ name: z.string().min(1), option: z.string().min(1) }),
      execute: async ({ name, option }) =>
        serial(async () => {
          const busy = await waitForControl(browser);
          if (busy) return busy;
          const page = await browser.page();
          const target = await locate(page, 'combobox', name);
          if (!target) return `There is no dropdown named "${name}".`;
          await noteCall(ctx, 'browser_choose', `Choosing “${option}” in “${name}”`, {
            name,
            option,
          });
          await target.selectOption({ label: option }, { timeout: ACTION_TIMEOUT_MS });
          await browser.captureStep(`Chose “${option}”`);
          return `Chose "${option}" in "${name}".`;
        }),
    }),

    browser_scroll: tool({
      description: 'Scroll the page down (or up) to see more.',
      inputSchema: z.object({ direction: z.enum(['down', 'up']).default('down') }),
      execute: async ({ direction }) =>
        serial(async () => {
          const busy = await waitForControl(browser);
          if (busy) return busy;
          const page = await browser.page();
          await page.mouse.wheel(0, direction === 'down' ? SCROLL_PIXELS : -SCROLL_PIXELS);
          return readPage(ctx, browser, `Scrolled ${direction}`);
        }),
    }),

    [browserSubmit.toolName]: tool({
      description:
        'Press a button that commits something (submit, pay, send, book, delete). Goes to your owner with the exact page, button and form values; it is rechecked before pressing.',
      inputSchema: browserSubmitInput,
      execute: async (input, { toolCallId }) =>
        executeAction(browserSubmit, input, toolCallId, ctx),
    }),
  };
}
