/**
 * Any app the owner connected through Composio (messenger.md, M2b). The agent can list what an app
 * can do, read with read-only actions, and propose changes through apps_do, which always asks.
 * What an app returns is other people's data, screened and fenced like an email.
 */

import { getAppAction, listAppActions, runTool } from '@hikiuke/integrations/composio';
import { type ToolSet, tool } from 'ai';
import { z } from 'zod';
import { appAction, appActionInput, connectedApp } from '../actions/app-action.ts';
import { executeAction } from '../actions/execute.ts';
import type { RunContext } from '../context.ts';
import { noteCall, noteResult, seeUntrusted } from './steps.ts';

const READ_RESULT_MAX_CHARS = 12_000;
const DESCRIPTION_CHARS = 160;

export function appTools(ctx: RunContext): ToolSet {
  if (ctx.apps.length === 0) return {};
  const names = ctx.apps.map((a) => `${a.slug} (${a.name})`).join(', ');
  return {
    apps_actions: tool({
      description: `Find what one of the owner's connected apps can do. Connected: ${names}. Pass a few words for what you need ("send a message to a channel", "find a file by name"): it searches all of the app's actions by meaning. Without words it lists the main ones.`,
      inputSchema: z.object({
        app: z.string().describe('The app slug.'),
        search: z
          .string()
          .optional()
          .describe('What you want to do, in a few words, e.g. "post a message" or "list files".'),
      }),
      execute: async ({ app, search }) => {
        const connected = connectedApp(ctx, app);
        await noteCall(ctx, `${app}_actions`, `Looking at what ${connected.name} can do`);
        const actions = await listAppActions(app, search);
        if (actions.length === 0)
          return `Nothing in ${connected.name} matched "${search}". Try other words.`;
        return actions
          .map(
            (a) =>
              `- ${a.slug} [${a.readOnly ? 'read' : a.destructive ? 'DESTRUCTIVE' : 'change'}] required: ${a.required.join(', ') || 'none'} — ${a.description.slice(0, DESCRIPTION_CHARS)}`,
          )
          .join('\n');
      },
    }),
    apps_read: tool({
      description:
        'Run a read-only action in a connected app (marked [read] by apps_actions). Anything that changes something must go through apps_do.',
      inputSchema: z.object({
        app: z.string(),
        action: z.string(),
        arguments: z.record(z.string(), z.unknown()),
      }),
      execute: async ({ app, action, arguments: args }) => {
        const connected = connectedApp(ctx, app);
        const spec = await getAppAction(app, action);
        if (!spec) return `${connected.name} has no action ${action}.`;
        if (!spec.readOnly) {
          return `${action} changes something in ${connected.name}, so it isn't a read. Propose it with apps_do; the owner decides.`;
        }
        await noteCall(ctx, `${app}_read`, `Reading ${connected.name}: ${spec.name}`, args);
        const data = await runTool(action, connected.target, args);
        const text = JSON.stringify(data).slice(0, READ_RESULT_MAX_CHARS);
        await noteResult(ctx, `${app}_read`, `Got ${connected.name} data back`);
        return seeUntrusted(ctx, `${connected.name} data`, text);
      },
    }),
    [appAction.toolName]: tool({
      description:
        'Propose a change in a connected app (create, update, send, delete). It always shows the owner a Receipt with every value and waits for their OK.',
      inputSchema: appActionInput,
      execute: async (input, { toolCallId }) => executeAction(appAction, input, toolCallId, ctx),
    }),
  };
}
