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

export type ReceiptPreview = EmailReplyReceipt;
