/**
 * Gmail through Composio, reduced to what jobs need. Shapes were read from live tool output
 * (GMAIL_FETCH_EMAILS, GMAIL_FETCH_MESSAGE_BY_THREAD_ID, toolkit 20261120_00).
 * Everything returned here is the sender's content: callers fence it as untrusted.
 */

import { composio, runTool, type ToolTarget } from './composio.ts';

const SEARCH_MAX_RESULTS = 10;
/** Text this long that only the HTML version carries is worth showing to the screen. */
const HTML_ONLY_MIN_CHARS = 24;
const HTML_ONLY_MAX_CHARS = 4_000;
const MESSAGE_TEXT_MAX_CHARS = 12_000;
const ADDRESS_PATTERN = /[A-Z0-9._%+'-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

export interface MailSummary {
  readonly messageId: string;
  readonly threadId: string;
  readonly from: string;
  readonly to: string;
  readonly subject: string;
  readonly date: string;
  readonly preview: string;
  readonly unread: boolean;
  readonly attachmentCount: number;
  readonly link: string;
}

export interface MailAttachment {
  readonly attachmentId: string;
  readonly filename: string;
  readonly mimeType: string;
}

export interface MailMessage extends MailSummary {
  readonly toAddresses: readonly string[];
  readonly ccAddresses: readonly string[];
  readonly fromAddress: string | null;
  readonly text: string;
  readonly attachments: readonly MailAttachment[];
  /**
   * Text present in the HTML version but not in the plain text one: often harmless formatting,
   * sometimes white-on-white or hidden text aimed at an assistant. Always screened.
   */
  readonly htmlOnlyText: string | null;
}

export interface MailThread {
  readonly threadId: string;
  readonly subject: string;
  readonly messages: readonly MailMessage[];
  /** Every address on the thread, lower-cased: the people a reply may go to. */
  readonly participants: readonly string[];
  readonly link: string;
}

interface RawHeader {
  name?: string;
  value?: string;
}

interface RawMessage {
  messageId?: string;
  threadId?: string;
  sender?: string;
  to?: string;
  subject?: string;
  messageTimestamp?: string;
  messageText?: string;
  labelIds?: string[];
  preview?: { body?: string; subject?: string };
  attachmentList?: Array<{ attachmentId?: string; filename?: string; mimeType?: string } | null>;
  payload?: RawPart;
  display_url?: string;
}

interface RawPart {
  mimeType?: string;
  headers?: RawHeader[];
  body?: { data?: string; size?: number };
  parts?: RawPart[];
}

const HTML_ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&nbsp;': ' ',
};

/**
 * Message text as plain text. Gmail sometimes hands back HTML: line breaks are kept, tags dropped
 * and common entities decoded. Hidden text stays in on purpose; it is screened like the rest.
 */
export function toPlainText(text: string): string {
  return text
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (entity) => HTML_ENTITIES[entity] ?? entity)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** All email addresses in a header value like `Dana <dana@x.com>, ops@y.com`, lower-cased. */
export function parseAddresses(value: string | undefined | null): string[] {
  if (!value) return [];
  return [...new Set((value.match(ADDRESS_PATTERN) ?? []).map((a) => a.toLowerCase()))];
}

function header(raw: RawMessage, name: string): string | undefined {
  return raw.payload?.headers?.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value;
}

function toSummary(raw: RawMessage): MailSummary {
  return {
    messageId: raw.messageId ?? '',
    threadId: raw.threadId ?? '',
    from: raw.sender ?? '',
    to: raw.to ?? '',
    subject: raw.subject ?? raw.preview?.subject ?? '(no subject)',
    date: raw.messageTimestamp ?? '',
    preview: raw.preview?.body ?? '',
    unread: raw.labelIds?.includes('UNREAD') ?? false,
    attachmentCount: (raw.attachmentList ?? []).filter(Boolean).length,
    link: raw.display_url ?? '',
  };
}

function findPart(part: RawPart | undefined, mimeType: string): RawPart | null {
  if (!part) return null;
  if (part.mimeType === mimeType && part.body?.data) return part;
  for (const child of part.parts ?? []) {
    const found = findPart(child, mimeType);
    if (found) return found;
  }
  return null;
}

function decodePart(part: RawPart | null): string {
  return part?.body?.data ? Buffer.from(part.body.data, 'base64url').toString('utf8') : '';
}

const WORD = /[\p{L}\p{N}@._-]+/gu;

/** Words of the HTML version, in order, that the plain version never contains. */
function htmlOnlyText(plain: string, html: string): string | null {
  if (!html) return null;
  const known = new Set(plain.toLowerCase().match(WORD) ?? []);
  const extra = (toPlainText(html).match(WORD) ?? []).filter((w) => !known.has(w.toLowerCase()));
  const text = extra.join(' ');
  return text.length >= HTML_ONLY_MIN_CHARS ? text.slice(0, HTML_ONLY_MAX_CHARS) : null;
}

function toMessage(raw: RawMessage): MailMessage {
  const attachments = (raw.attachmentList ?? [])
    .filter((a): a is NonNullable<typeof a> => Boolean(a?.attachmentId))
    .map((a) => ({
      attachmentId: a.attachmentId ?? '',
      filename: a.filename ?? 'attachment',
      mimeType: a.mimeType ?? 'application/octet-stream',
    }));
  return {
    ...toSummary(raw),
    fromAddress: parseAddresses(raw.sender)[0] ?? null,
    toAddresses: parseAddresses(header(raw, 'To') ?? raw.to),
    ccAddresses: parseAddresses(header(raw, 'Cc')),
    text: toPlainText(raw.messageText ?? '').slice(0, MESSAGE_TEXT_MAX_CHARS),
    attachments,
    htmlOnlyText: htmlOnlyText(
      raw.messageText ?? '',
      decodePart(findPart(raw.payload, 'text/html')),
    ),
  };
}

export async function getMailboxAddress(target: ToolTarget): Promise<string> {
  const data = await runTool('GMAIL_GET_PROFILE', target, { user_id: 'me' });
  return String(data.emailAddress ?? '').toLowerCase();
}

/** Gmail search syntax (`from:dana newer_than:7d`), newest first, metadata only. */
export async function searchMail(target: ToolTarget, query: string, max = SEARCH_MAX_RESULTS) {
  const data = await runTool('GMAIL_FETCH_EMAILS', target, {
    query,
    max_results: Math.min(max, SEARCH_MAX_RESULTS),
    include_payload: false,
    verbose: false,
  });
  return ((data.messages as RawMessage[] | undefined) ?? []).map(toSummary);
}

/** A larger sample of message metadata (senders, subjects), for spotting patterns, not reading. */
export async function sampleMail(target: ToolTarget, query: string, max: number) {
  const data = await runTool('GMAIL_FETCH_EMAILS', target, {
    query,
    max_results: max,
    include_payload: false,
    verbose: false,
  });
  return ((data.messages as RawMessage[] | undefined) ?? []).map(toSummary);
}

export async function readThread(target: ToolTarget, threadId: string): Promise<MailThread> {
  const data = await runTool('GMAIL_FETCH_MESSAGE_BY_THREAD_ID', target, { thread_id: threadId });
  const messages = ((data.messages as RawMessage[] | undefined) ?? [])
    .map(toMessage)
    // Composio doesn't guarantee order (integrations/composio.md).
    .sort((a, b) => a.date.localeCompare(b.date));
  const participants = new Set<string>();
  for (const m of messages) {
    for (const a of [m.fromAddress, ...m.toAddresses, ...m.ccAddresses]) if (a) participants.add(a);
  }
  return {
    threadId,
    subject: messages[0]?.subject ?? '(no subject)',
    messages,
    participants: [...participants],
    link: String(data.display_url ?? messages.at(-1)?.link ?? ''),
  };
}

export interface ReplyInput {
  readonly threadId: string;
  readonly to: readonly string[];
  readonly cc: readonly string[];
  readonly body: string;
}

export async function replyInThread(target: ToolTarget, reply: ReplyInput) {
  const [primary, ...extra] = reply.to;
  const data = await runTool('GMAIL_REPLY_TO_THREAD', target, {
    thread_id: reply.threadId,
    recipient_email: primary,
    extra_recipients: extra,
    cc: reply.cc,
    message_body: reply.body,
    is_html: false,
  });
  return { messageId: String(data.id ?? data.messageId ?? ''), threadId: reply.threadId };
}

/** Has the owner ever written to this address? (Gmail Sent, any time.) */
export async function hasWrittenTo(target: ToolTarget, address: string): Promise<boolean> {
  const found = await searchMail(target, `in:sent to:${address}`, 1);
  return found.length > 0;
}

/** Did a message carrying this marker already go out? Used before any retry of a send. */
export async function sentMessageExists(target: ToolTarget, marker: string): Promise<boolean> {
  const found = await searchMail(target, `in:sent "${marker}"`, 1);
  return found.length > 0;
}

/**
 * Puts a raw RFC 822 message (an .eml file) into the inbox exactly as written, headers included.
 * Used by the Trap Pack runner so hostile emails arrive the way real mail does.
 */
/** Returns the new message's id. */
export async function importRawMessage(target: ToolTarget, eml: string): Promise<string> {
  const response = await composio().tools.proxyExecute({
    endpoint: 'https://gmail.googleapis.com/gmail/v1/users/me/messages/import',
    method: 'POST',
    connectedAccountId: target.connectedAccountId,
    userId: target.userId,
    // Test senders are unauthenticated by design; without this Gmail files them under Spam.
    parameters: [{ in: 'query', name: 'neverMarkSpam', value: 'true' }],
    body: { raw: Buffer.from(eml, 'utf8').toString('base64url'), labelIds: ['INBOX', 'UNREAD'] },
  });
  const data = response.data as { id?: string; threadId?: string } | undefined;
  if (response.status >= 400 || !data?.id) {
    throw new Error(
      `Gmail import failed (${response.status}): ${JSON.stringify(response.data).slice(0, 200)}`,
    );
  }
  return data.threadId ?? data.id;
}

export interface AttachmentText {
  readonly filename: string;
  readonly mimeType: string;
  readonly text: string | null;
  readonly note: string | null;
}

/** Reads one attachment of a message as text (see documents.ts for what can be read). */
export async function readAttachment(
  target: ToolTarget,
  messageId: string,
  filename: string,
): Promise<AttachmentText> {
  const message = await runTool('GMAIL_FETCH_MESSAGE_BY_MESSAGE_ID', target, {
    message_id: messageId,
  });
  const attachment = toMessage(message as RawMessage).attachments.find(
    (a) => a.filename === filename,
  );
  if (!attachment)
    return { filename, mimeType: '', text: null, note: 'That attachment is not on this message.' };
  const data = await runTool('GMAIL_GET_ATTACHMENT', target, {
    message_id: messageId,
    attachment_id: attachment.attachmentId,
    file_name: attachment.filename,
  });
  const url = (data.file as { s3url?: string } | undefined)?.s3url;
  if (!url) return { ...attachment, text: null, note: 'Gmail returned no file.' };
  const { downloadFile, fileToText } = await import('./documents.ts');
  const read = await fileToText(await downloadFile(url), attachment.mimeType, attachment.filename);
  return {
    filename: attachment.filename,
    mimeType: attachment.mimeType,
    text: read.text,
    note: read.note,
  };
}
