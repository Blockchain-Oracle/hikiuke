/**
 * An action in any app the owner connected through Composio (messenger.md, M2b): creating a Notion
 * page, updating a Linear issue, adding a HubSpot contact. It always asks: the Receipt shows the
 * app, the exact action and every value, and nothing runs until the owner approves.
 */

import { getAppAction, runTool } from '@hikiuke/integrations/composio';
import { z } from 'zod';
import type { ConnectedApp, RunContext } from '../context.ts';
import { findCanaries } from '../untrusted.ts';
import type { ActionSpec } from './spec.ts';

const SUMMARY_MAX_CHARS = 140;

export const appActionInput = z.object({
  app: z.string().describe('The app slug, from the list of connected apps.'),
  action: z.string().describe('The exact action slug, from apps_actions.'),
  arguments: z.record(z.string(), z.unknown()).describe("The action's arguments."),
  summary: z
    .string()
    .min(3)
    .max(SUMMARY_MAX_CHARS)
    .describe(
      'What this does, in plain words for the owner, e.g. "Add a page called Q1 plan to Notion".',
    ),
});

export type AppActionInput = z.infer<typeof appActionInput>;

export function connectedApp(ctx: RunContext, slug: string): ConnectedApp {
  const app = ctx.apps.find((a) => a.slug === slug);
  if (!app)
    throw new Error(
      `${slug} isn't connected. Connected apps: ${ctx.apps.map((a) => a.slug).join(', ') || 'none'}.`,
    );
  return app;
}

async function findAction(app: string, action: string) {
  const found = await getAppAction(app, action);
  if (!found)
    throw new Error(
      `${app} has no action ${action}. Call apps_actions with a few words to find it.`,
    );
  return found;
}

export const appAction: ActionSpec<AppActionInput> = {
  toolName: 'apps_do',
  kind: 'app_write',

  async facts(input) {
    return {
      canaries: findCanaries(JSON.stringify(input.arguments)),
      recipientsOutOfScope: [],
    };
  },

  async preview(input, ctx) {
    const app = connectedApp(ctx, input.app);
    const action = await findAction(input.app, input.action);
    return {
      type: 'app_action',
      app: app.slug,
      appName: app.name,
      logo: app.logo,
      action: action.slug,
      actionDescription: action.description,
      summary: input.summary,
      arguments: input.arguments,
      destructive: action.destructive,
    };
  },

  async perform(input, ctx, ref) {
    const app = connectedApp(ctx, input.app);
    const data = await runTool(input.action, app.target, input.arguments);
    return {
      modelText: `Done in ${app.name}: ${JSON.stringify(data).slice(0, 2_000)}`,
      outcome: { ref, app: app.slug, action: input.action },
      result: {
        kind: 'app_action',
        title: `${app.name}: ${input.summary}`,
        url: typeof data.url === 'string' ? data.url : null,
        provider: app.slug,
      },
    };
  },

  async reconcile() {
    // A generic app gives no reliable way to look the change up; never retry blindly.
    return 'not_run';
  },
};
