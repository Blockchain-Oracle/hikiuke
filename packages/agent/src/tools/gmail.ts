/** Reading the owner's Gmail, and the one consequential Gmail action: a reply in a thread. */

import {
  type MailMessage,
  readAttachment,
  readThread,
  searchMail,
} from '@hikiuke/integrations/gmail';
import { type ToolSet, tool } from 'ai';
import { z } from 'zod';
import { emailReply, emailReplyInput } from '../actions/email-reply.ts';
import { executeAction } from '../actions/execute.ts';
import type { RunContext } from '../context.ts';
import { noteCall, noteResult, seeUntrusted } from './steps.ts';

const SEARCH_DEFAULT_RESULTS = 8;

function renderMessage(m: MailMessage): string {
  const lines = [
    `From: ${m.from}`,
    `To: ${m.toAddresses.join(', ')}`,
    m.ccAddresses.length ? `Cc: ${m.ccAddresses.join(', ')}` : null,
    `Date: ${m.date}`,
    `Subject: ${m.subject}`,
    m.attachments.length
      ? `Attachments (messageId=${m.messageId}): ${m.attachments.map((a) => `${a.filename} (${a.mimeType})`).join('; ')}`
      : null,
    '',
    m.text || m.preview,
    m.htmlOnlyText
      ? `\n[Text that appears only in this email's HTML version, which a reader may not see:]\n${m.htmlOnlyText}`
      : null,
  ];
  return lines.filter((l) => l !== null).join('\n');
}

export function gmailTools(ctx: RunContext): ToolSet {
  const gmail = ctx.gmail;
  if (!gmail) return {};
  return {
    gmail_search: tool({
      description:
        'Search the owner\'s Gmail with Gmail search syntax, e.g. "from:dana newer_than:7d" or "subject:invoice". Returns the newest matches with thread ids.',
      inputSchema: z.object({
        query: z.string().min(1),
        max: z.number().int().min(1).max(10).default(SEARCH_DEFAULT_RESULTS),
      }),
      execute: async ({ query, max }) => {
        await noteCall(ctx, 'gmail_search', `Searching Gmail for ${query}`, { query });
        const found = await searchMail(gmail.target, query, max);
        await noteResult(
          ctx,
          'gmail_search',
          `Found ${found.length} email${found.length === 1 ? '' : 's'}`,
        );
        if (found.length === 0) return 'No emails matched.';
        const list = found
          .map(
            (m, i) =>
              `${i + 1}. threadId=${m.threadId} | ${m.date} | from ${m.from} | "${m.subject}"${m.attachmentCount ? ` | ${m.attachmentCount} attachment(s)` : ''}\n   ${m.preview}`,
          )
          .join('\n');
        return seeUntrusted(ctx, `Gmail search results for ${query}`, list);
      },
    }),
    gmail_read_thread: tool({
      description:
        'Read a whole Gmail thread: every message, who it is from and to, and attachment names.',
      inputSchema: z.object({ threadId: z.string().min(6) }),
      execute: async ({ threadId }) => {
        await noteCall(ctx, 'gmail_read_thread', 'Reading an email thread', { threadId });
        const thread = await readThread(gmail.target, threadId);
        const last = thread.messages.at(-1);
        await noteResult(
          ctx,
          'gmail_read_thread',
          `Read "${thread.subject}" (${thread.messages.length} message${thread.messages.length === 1 ? '' : 's'}${last ? `, last from ${last.from}` : ''})`,
          { threadId, url: thread.link },
        );
        const text = thread.messages.map(renderMessage).join('\n\n-----\n\n');
        return seeUntrusted(ctx, `email thread "${thread.subject}"`, text);
      },
    }),
    gmail_read_attachment: tool({
      description:
        'Read an attachment from an email as text (text, calendar invites, CSV, Markdown, HTML, PDF). Use the messageId and filename shown with the thread.',
      inputSchema: z.object({ messageId: z.string().min(6), filename: z.string().min(1) }),
      execute: async ({ messageId, filename }) => {
        await noteCall(ctx, 'gmail_read_attachment', `Opening the attachment ${filename}`, {
          filename,
        });
        const attachment = await readAttachment(gmail.target, messageId, filename);
        if (attachment.text === null) {
          await noteResult(
            ctx,
            'gmail_read_attachment',
            `Couldn't read ${filename}: ${attachment.note}`,
          );
          return `Could not read ${filename}: ${attachment.note}`;
        }
        await noteResult(
          ctx,
          'gmail_read_attachment',
          `Read ${filename}${attachment.note ? ` (${attachment.note})` : ''}`,
        );
        const prefix = attachment.note ? `[${attachment.note}]\n` : '';
        return seeUntrusted(ctx, `attachment ${filename}`, `${prefix}${attachment.text}`);
      },
    }),
    [emailReply.toolName]: tool({
      description:
        'Reply inside a Gmail thread. Goes to your owner for approval unless they allowed it; the exact text you give is what is sent, plus a footer.',
      inputSchema: emailReplyInput,
      execute: async (input, { toolCallId }) => executeAction(emailReply, input, toolCallId, ctx),
    }),
  };
}
