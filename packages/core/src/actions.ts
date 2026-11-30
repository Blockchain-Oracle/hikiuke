/**
 * Consequential actions and authority (flows.md §2, 01-product.md rule 3).
 * One approval flow for every provider; the policy is code, never prompt.
 */

export const ACTION_KINDS = [
  'send_email',
  'calendar_write',
  'drive_write',
  'github_review',
  'github_push',
  'form_submit',
  'checkout',
  'booking',
  'chat_post',
  'delete',
  'app_write',
] as const;

export type ActionKind = (typeof ACTION_KINDS)[number];

export const ACTION_KIND_LABEL: Record<ActionKind, string> = {
  send_email: 'Send email',
  calendar_write: 'Change your calendar',
  drive_write: 'Save to Drive',
  github_review: 'Post a review or comment on GitHub',
  github_push: 'Push code',
  form_submit: 'Submit a form',
  checkout: 'Pay',
  booking: 'Book',
  chat_post: 'Post a message',
  delete: 'Delete something',
  app_write: 'Change something in a connected app',
};

/** What the agent may do for a given action kind. */
export const AUTHORITY_LEVELS = ['alone', 'known', 'ask', 'never'] as const;
export type AuthorityLevel = (typeof AUTHORITY_LEVELS)[number];

export const AUTHORITY_LABEL: Record<AuthorityLevel, string> = {
  alone: 'Do it alone',
  known: "Alone for people I've written to before",
  ask: 'Ask me first',
  never: 'Never',
};

/**
 * The locked floor: kinds that always ask, whatever a routine's authority says.
 * A rule can never lift these (references.md: a rule cannot approve the action that proposed it).
 */
export const ALWAYS_ASK: readonly ActionKind[] = ['checkout', 'booking', 'delete', 'app_write'];

/** Defaults for a new account: ask before anything consequential. */
export const DEFAULT_AUTHORITY: Record<ActionKind, AuthorityLevel> = {
  send_email: 'ask',
  calendar_write: 'ask',
  drive_write: 'ask',
  github_review: 'ask',
  github_push: 'ask',
  form_submit: 'ask',
  checkout: 'ask',
  booking: 'ask',
  chat_post: 'ask',
  delete: 'never',
  app_write: 'ask',
};

export const APPROVAL_STATUSES = [
  'pending',
  'approved',
  'declined',
  'expired',
  'executing',
  'done',
  'not_run',
  'uncertain',
] as const;

export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];
