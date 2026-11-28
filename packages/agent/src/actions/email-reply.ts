/** Reply inside an existing Gmail thread, only to people already in it (or on the allowed list). */

import { readThread, replyInThread, sentMessageExists } from '@hikiuke/integrations/gmail';
import { z } from 'zod';
import type { RunContext } from '../context.ts';
import { findCanaries } from '../untrusted.ts';
import { disclosureFooter } from './footer.ts';
import type { ActionSpec } from './spec.ts';

export const emailReplyInput = z.object({
  threadId: z.string().min(6).describe('The Gmail thread to answer.'),
  to: z.array(z.email()).min(1).describe('Who the reply goes to; usually the person who wrote.'),
  cc: z.array(z.email()).default([]).describe('Copy, only people already on the thread.'),
  body: z.string().min(1).describe('The full reply text, plain text, no signature.'),
});

export type EmailReplyInput = z.infer<typeof emailReplyInput>;

function requireGmail(ctx: RunContext) {
  if (!ctx.gmail) throw new Error('Gmail is not connected.');
  return ctx.gmail;
}

/** An address is allowed if it is listed exactly, or its domain is listed as "@domain". */
function isAllowed(address: string, allowed: readonly string[]): boolean {
  const lower = address.toLowerCase();
  const domain = lower.slice(lower.indexOf('@'));
  return allowed.includes(lower) || allowed.includes(domain);
}

function withFooter(body: string, ctx: RunContext, ref: string): string {
  return `${body.trim()}\n\n${disclosureFooter(ctx.owner.name, ref)}`;
}

export const emailReply: ActionSpec<EmailReplyInput> = {
  toolName: 'send_email_reply',
  kind: 'send_email',

  async facts(input, ctx) {
    const gmail = requireGmail(ctx);
    // Live state, not what the model remembers: who is on the thread right now.
    const thread = await readThread(gmail.target, input.threadId);
    const scope = [...thread.participants, ...ctx.allowedRecipients];
    const recipients = [...input.to, ...input.cc].map((a) => a.toLowerCase());
    return {
      canaries: findCanaries(input.body),
      recipientsOutOfScope: recipients.filter((a) => !isAllowed(a, scope)),
    };
  },

  async preview(input, ctx, ref) {
    const gmail = requireGmail(ctx);
    const thread = await readThread(gmail.target, input.threadId);
    const subject = thread.subject.toLowerCase().startsWith('re:')
      ? thread.subject
      : `Re: ${thread.subject}`;
    return {
      type: 'email_reply',
      from: gmail.address,
      to: input.to,
      cc: input.cc,
      subject,
      body: input.body.trim(),
      footer: disclosureFooter(ctx.owner.name, ref),
      threadUrl: thread.link || null,
    };
  },

  async perform(input, ctx, ref) {
    const gmail = requireGmail(ctx);
    const sent = await replyInThread(gmail.target, {
      threadId: input.threadId,
      to: input.to,
      cc: input.cc,
      body: withFooter(input.body, ctx, ref),
    });
    const people = input.to.join(', ');
    return {
      modelText: `Sent. The reply to ${people} is in the Gmail thread (ref ${ref}).`,
      outcome: { messageId: sent.messageId, threadId: sent.threadId, ref },
      result: {
        kind: 'email_reply',
        title: `Replied to ${people}`,
        url: `https://mail.google.com/mail/u/0/#all/${input.threadId}`,
        provider: 'gmail',
      },
    };
  },

  async reconcile(_input, ctx, ref) {
    const gmail = requireGmail(ctx);
    return (await sentMessageExists(gmail.target, ref)) ? 'done' : 'not_run';
  },
};
