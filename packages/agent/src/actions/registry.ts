/** Every consequential action the agent can propose, by tool name. */

import { appAction } from './app-action.ts';
import { browserSubmit } from './browser-submit.ts';
import { calendarCreate, calendarMove } from './calendar-event.ts';
import { emailReply } from './email-reply.ts';
import { githubComment } from './github-comment.ts';
import { githubReview } from './github-review.ts';
import type { ActionSpec } from './spec.ts';

// biome-ignore lint/suspicious/noExplicitAny: specs are looked up by name; each validates its own input.
export const ACTION_SPECS: Record<string, ActionSpec<any>> = {
  [emailReply.toolName]: emailReply,
  [calendarCreate.toolName]: calendarCreate,
  [calendarMove.toolName]: calendarMove,
  [browserSubmit.toolName]: browserSubmit,
  [githubReview.toolName]: githubReview,
  [githubComment.toolName]: githubComment,
  [appAction.toolName]: appAction,
};

export function actionSpecFor(toolName: string) {
  return ACTION_SPECS[toolName] ?? null;
}
