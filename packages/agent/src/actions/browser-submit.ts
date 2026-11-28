/**
 * Pressing a button that commits something on a website (submit, pay, send, delete...). The
 * Receipt shows the page, the button and the exact values the form will send. Right before
 * pressing, the live page is checked against it: same page, same button, same values.
 */

import { z } from 'zod';
import { formValues, locate, samePage } from '../browser-page.ts';
import type { RunContext } from '../context.ts';
import { canonicalJson } from '../hash.ts';
import { findCanaries } from '../untrusted.ts';
import type { ActionSpec } from './spec.ts';

const SETTLE_TIMEOUT_MS = 10_000;

export const browserSubmitInput = z.object({
  role: z.enum(['button', 'link']).default('button'),
  name: z.string().min(1).describe("The button's visible label, exactly as on the page."),
  summary: z
    .string()
    .min(5)
    .max(300)
    .describe('What pressing it does, in plain words, for the owner.'),
});

export type BrowserSubmitInput = z.infer<typeof browserSubmitInput>;

function requireBrowser(ctx: RunContext) {
  if (!ctx.browser) throw new Error('Hosted browsers are not available on this server.');
  return ctx.browser;
}

async function liveTarget(ctx: RunContext, input: BrowserSubmitInput) {
  const page = await requireBrowser(ctx).page();
  const button = await locate(page, input.role, input.name);
  if (!button) throw new Error(`There is no "${input.name}" ${input.role} on the page any more.`);
  return { page, button };
}

export const browserSubmit: ActionSpec<BrowserSubmitInput> = {
  toolName: 'browser_submit',
  kind: 'form_submit',

  async facts(input, ctx) {
    const { button } = await liveTarget(ctx, input);
    const fields = await formValues(button);
    return {
      canaries: findCanaries(fields.map((f) => f.value).join('\n')),
      recipientsOutOfScope: [],
    };
  },

  async preview(input, ctx) {
    const { page, button } = await liveTarget(ctx, input);
    await requireBrowser(ctx).captureStep(`Ready to press “${input.name}”`);
    return {
      type: 'browser_action',
      url: page.url(),
      pageTitle: await page.title(),
      button: input.name,
      fields: await formValues(button),
      summary: input.summary,
      frameKey: null,
    };
  },

  async perform(input, ctx, ref, approved) {
    if (approved.type !== 'browser_action') throw new Error('Wrong Receipt for a browser action.');
    const { page, button } = await liveTarget(ctx, input);
    // Recheck before pressing: the page, the button and every value must be what was approved.
    if (!samePage(page.url(), approved.url)) {
      throw new Error(`The browser is on ${page.url()}, not the page you approved.`);
    }
    if (!(await button.isEnabled())) throw new Error(`“${input.name}” can't be pressed right now.`);
    const now = await formValues(button);
    if (canonicalJson(now) !== canonicalJson(approved.fields)) {
      throw new Error('The form changed since you approved it, so I did not press it.');
    }
    await button.click();
    await page.waitForLoadState('domcontentloaded', { timeout: SETTLE_TIMEOUT_MS }).catch(() => {});
    await requireBrowser(ctx).captureStep(`Pressed “${input.name}”`);
    const host = new URL(page.url()).host;
    return {
      modelText: `Pressed "${input.name}". The page is now ${page.url()} ("${await page.title()}").`,
      outcome: { url: page.url(), ref },
      result: {
        kind: 'browser_submit',
        title: `Pressed “${input.name}” on ${host}`,
        url: page.url(),
        provider: 'solari',
      },
    };
  },

  // A press either happened or it didn't; there is no destination to search afterwards.
  async reconcile() {
    return 'not_run';
  },
};
