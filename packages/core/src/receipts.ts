/**
 * What a Read-back Receipt shows (look.md, the signature element). Built on the server when the
 * agent proposes an action, stored with the approval, and rendered the same on every surface.
 */

export interface EmailReplyReceipt {
  readonly type: 'email_reply';
  /** The owner's mailbox it goes out from. */
  readonly from: string;
  readonly to: readonly string[];
  readonly cc: readonly string[];
  readonly subject: string;
  /** The text the agent wrote, exactly. */
  readonly body: string;
  /** Added by Hikiuke to every message; the reference also proves whether it was sent. */
  readonly footer: string;
  readonly threadUrl: string | null;
}

export interface CalendarEventReceipt {
  readonly type: 'calendar_event';
  readonly action: 'create' | 'move';
  /** The owner's calendar it is written to. */
  readonly calendar: string;
  readonly title: string;
  /** Local wall-clock times, "YYYY-MM-DDTHH:MM", in `timeZone`. */
  readonly start: string;
  readonly end: string;
  readonly timeZone: string;
  /** For a move: where it was. */
  readonly previousStart: string | null;
  readonly attendees: readonly string[];
  /** Whether Google emails the guests (send_updates), always stated explicitly. */
  readonly notifyGuests: boolean;
  readonly meetLink: boolean;
  /** Hikiuke's note added to the event description, with its reference. */
  readonly footer: string;
  readonly eventUrl: string | null;
}

export interface BrowserActionReceipt {
  readonly type: 'browser_action';
  /** The page the button is on, exactly. */
  readonly url: string;
  readonly pageTitle: string;
  /** The button's visible label. */
  readonly button: string;
  /** What the form will send, as shown on the page (secret-looking fields masked). */
  readonly fields: readonly { label: string; value: string }[];
  /** What pressing it does, in the agent's words. */
  readonly summary: string;
  /** The replay frame of the page when it was proposed. */
  readonly frameKey: string | null;
}

export interface GitHubReviewReceipt {
  readonly type: 'github_review';
  /** owner/name, exactly. */
  readonly repo: string;
  readonly number: number;
  readonly title: string;
  /** The commit the review is tied to; a newer push makes it outdated, not silently moved. */
  readonly commitSha: string;
  /** The walkthrough comment, exactly as it will appear. */
  readonly body: string;
  readonly comments: readonly { path: string; line: number; body: string }[];
  /** Added by Hikiuke to every review; the reference also proves whether it was posted. */
  readonly footer: string;
  readonly prUrl: string;
}

export interface GitHubCommentReceipt {
  readonly type: 'github_comment';
  readonly repo: string;
  readonly number: number;
  readonly title: string;
  /** The comment, exactly as it will appear. */
  readonly body: string;
  readonly footer: string;
  readonly prUrl: string;
}

/** Any other connected app (messenger.md, M2b): the app, the exact action and its exact values. */
export interface AppActionReceipt {
  readonly type: 'app_action';
  readonly app: string;
  readonly appName: string;
  readonly logo: string | null;
  readonly action: string;
  /** The app's own description of the action. */
  readonly actionDescription: string;
  /** What the agent says it is doing, in plain words. */
  readonly summary: string;
  readonly arguments: Readonly<Record<string, unknown>>;
  readonly destructive: boolean;
}

export type ReceiptPreview =
  | EmailReplyReceipt
  | CalendarEventReceipt
  | BrowserActionReceipt
  | GitHubReviewReceipt
  | GitHubCommentReceipt
  | AppActionReceipt;

/** Who an action reaches: email recipients or calendar guests. */
export function receiptPeople(preview: ReceiptPreview): readonly string[] {
  if (preview.type === 'email_reply') return [...preview.to, ...preview.cc];
  if (preview.type === 'calendar_event') return preview.attendees;
  return [];
}

/** A one-line title for lists and notifications. */
export function receiptHeadline(preview: ReceiptPreview): string {
  if (preview.type === 'email_reply') return `${preview.subject} to ${preview.to.join(', ')}`;
  if (preview.type === 'browser_action')
    return `Press “${preview.button}” on ${preview.url.replace(/^https?:\/\//, '').split('/')[0]}`;
  if (preview.type === 'github_review')
    return `Review ${preview.repo}#${preview.number} at ${preview.commitSha.slice(0, 7)}`;
  if (preview.type === 'github_comment') return `Comment on ${preview.repo}#${preview.number}`;
  if (preview.type === 'app_action') return `${preview.appName}: ${preview.summary}`;
  const verb = preview.action === 'move' ? 'Move' : 'Add';
  return `${verb} “${preview.title}” to ${preview.start.replace('T', ' ')}`;
}
