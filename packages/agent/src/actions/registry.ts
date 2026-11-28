/** Every consequential action the agent can propose, by tool name. */

import { emailReply } from './email-reply.ts';
import type { ActionSpec } from './spec.ts';

// biome-ignore lint/suspicious/noExplicitAny: specs are looked up by name; each validates its own input.
export const ACTION_SPECS: Record<string, ActionSpec<any>> = {
  [emailReply.toolName]: emailReply,
};

export function actionSpecFor(toolName: string) {
  return ACTION_SPECS[toolName] ?? null;
}
