import { triageMail } from '@hikiuke/agent/triage/triage-mail';
import { QUEUES } from '@hikiuke/core/queues';
import {
  getActiveConnection,
  listConnections,
  setConnectionStatus,
} from '@hikiuke/db/queries/connections';
import { getControls } from '@hikiuke/db/queries/controls';
import { insertMailItem, setMailItemRun } from '@hikiuke/db/queries/mail';
import { insertAgentNote } from '@hikiuke/db/queries/notes';
import { insertNotice } from '@hikiuke/db/queries/notices';
import { claimDelivery, getRoutineByTemplate, INBOX_TEMPLATE } from '@hikiuke/db/queries/routines';
import { createRun } from '@hikiuke/db/queries/runs';
import { getSender } from '@hikiuke/db/queue';
import {
  GMAIL_NEW_MESSAGE,
  parseWebhook,
  type WebhookEvent,
} from '@hikiuke/integrations/composio-triggers';
import { hasWrittenTo } from '@hikiuke/integrations/gmail';
import { NextResponse } from 'next/server';
import { noteFiledMail } from '@/lib/server/filed-note';
import { advance } from '@/lib/server/queue';

const SUMMARY_MAX_CHARS = 90;
/**
 * Filed mail that still gets a second look for cards (M7): booking confirmations, appointments
 * and refunds arrive as receipts and service notices. Codes, sign-ins, promotions, newsletters and
 * pitches never do.
 */
const NOTICE_FILED_CATEGORIES = new Set(['receipts', 'service_notices']);

/** Queues the second look; a failure here never loses the email's triage. */
async function queueNotice(job: {
  userId: string;
  mailItemId: string;
  threadRef: string;
  subject: string;
  from: string | null;
  jobRunning: boolean;
}) {
  await (await getSender()).send(QUEUES.mailNotice, job).catch((error: unknown) => {
    console.warn(
      '[webhook:composio] notice not queued',
      error instanceof Error ? error.message : error,
    );
  });
}
const ok = (note: string) => NextResponse.json({ ok: true, note });

function field(data: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = data[key];
    if (typeof value === 'string' && value.length > 0) return value;
  }
  return '';
}

function labelsOf(data: Record<string, unknown>): string[] {
  const raw = data.label_ids ?? data.labelIds ?? data.labels;
  return Array.isArray(raw) ? raw.filter((l): l is string => typeof l === 'string') : [];
}

/** True when the message has a List-Unsubscribe header (newsletters, notifications, marketing). */
function isBulk(data: Record<string, unknown>): boolean {
  const payload = data.payload as { headers?: Array<{ name?: string }> } | undefined;
  const headers = payload?.headers ?? (data.headers as Array<{ name?: string }> | undefined) ?? [];
  return headers.some((h) => (h.name ?? '').toLowerCase() === 'list-unsubscribe');
}

function addressOf(sender: string): string {
  return (/<([^>]+)>/.exec(sender)?.[1] ?? sender).trim().toLowerCase();
}

/** A connected account Composio says has expired: mark it and tell the owner how to fix it. */
async function handleExpired(event: WebhookEvent) {
  if (!event.userId || !event.connectedAccountId) return ok('ignored');
  const connection = (await listConnections(event.userId)).find(
    (c) => c.externalId === event.connectedAccountId,
  );
  if (!connection) return ok('unknown account');
  await setConnectionStatus(event.userId, connection.id, 'expired');
  await insertNotice({
    userId: event.userId,
    kind: 'reconnect',
    title: 'Gmail access expired',
    body: 'Google stopped letting me read your mail. Reconnect it in Connections and I pick up where I left off.',
    fix: { kind: 'reconnect', provider: connection.provider },
  });
  return ok('marked expired');
}

/**
 * Composio's webhook: new mail for an owner who asked Hikiuke to look after their inbox.
 * Verified, deduplicated, then queued; the email itself is read by the agent as untrusted content,
 * so nothing from it is placed in the run's instructions.
 */
export async function POST(request: Request) {
  let event: WebhookEvent;
  try {
    event = await parseWebhook(request);
  } catch (error) {
    console.warn('[webhook:composio] rejected', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'invalid signature' }, { status: 401 });
  }
  if (!(await claimDelivery('composio', event.deliveryId))) return ok('duplicate');
  if (event.type.includes('expired')) return handleExpired(event);
  if (event.type !== 'composio.trigger.message' || event.triggerSlug !== GMAIL_NEW_MESSAGE)
    return ok('ignored');
  if (!event.userId || !event.connectedAccountId) return ok('unrouted');

  // A valid signature only proves it came from our project: check it is this owner's account.
  const gmail = await getActiveConnection(event.userId, 'gmail');
  if (!gmail || gmail.externalId !== event.connectedAccountId)
    return ok('not an active connection');
  const routine = await getRoutineByTemplate(event.userId, INBOX_TEMPLATE);
  if (routine?.status !== 'active') return ok('routine off');
  if ((await getControls(event.userId)).stopped) return ok('stopped');

  const threadId = field(event.data, 'thread_id', 'threadId');
  const sender = field(event.data, 'sender', 'from');
  const subject = field(event.data, 'subject') || '(no subject)';
  if (!threadId) return ok('no thread');
  // Never wake up for the owner's own mail (including the replies Hikiuke sends for them).
  if (gmail.accountLabel && sender.toLowerCase().includes(gmail.accountLabel.toLowerCase()))
    return ok('own mail');

  // "Dana Ito <dana@x.com>" reads as "Dana Ito"; a bare address stays as it is.
  const senderName =
    sender
      .replace(/\s*<[^>]+>\s*/, '')
      .replaceAll('"', '')
      .trim() || sender;
  // Triage before anything runs (messenger.md §9): codes, own sign-ins and bulk mail are filed
  // with a reason; a heads-up goes to the agent thread; only what needs the owner starts a job.
  const fromAddress = addressOf(sender);
  const target = { userId: event.userId, connectedAccountId: gmail.externalId };
  const facts = {
    from: sender,
    fromAddress,
    subject,
    text: field(event.data, 'message_text', 'messageText', 'preview', 'snippet', 'body'),
    labels: labelsOf(event.data),
    bulk: isBulk(event.data),
  };
  const decision = await triageMail(facts, {
    ownerWroteBefore: await hasWrittenTo(target, fromAddress).catch(() => false),
  }).catch((error: unknown) => {
    console.warn(
      '[webhook:composio] triage failed',
      error instanceof Error ? error.message : error,
    );
    // When triage can't decide, the job runs as before: better a needless run than a missed email.
    return {
      bucket: 'needs_you' as const,
      category: 'unsorted',
      reason: "Couldn't sort it automatically, so I looked at it.",
      decidedBy: 'fallback',
      headline: null,
      costMicros: 0,
    };
  });
  const messageId = field(event.data, 'message_id', 'messageId', 'id') || `${threadId}:${subject}`;
  const item = await insertMailItem({
    userId: event.userId,
    connectionId: gmail.id,
    messageId,
    threadRef: threadId,
    fromName: senderName || null,
    fromAddress,
    subject,
    bucket: decision.bucket,
    category: decision.category,
    reason: decision.reason,
    decidedBy: decision.decidedBy,
  });
  if (!item) return ok('already triaged');
  const notice = {
    userId: event.userId,
    mailItemId: item.id,
    threadRef: threadId,
    subject,
    from: senderName || null,
  };
  if (decision.bucket !== 'filed' || NOTICE_FILED_CATEGORIES.has(decision.category)) {
    await queueNotice({ ...notice, jobRunning: decision.bucket === 'needs_you' });
  }
  if (decision.bucket === 'filed') {
    await noteFiledMail(event.userId, {
      subject,
      from: senderName || null,
      category: decision.category,
      reason: decision.reason,
    });
    return ok(`filed: ${decision.decidedBy}`);
  }
  if (decision.bucket === 'worth_telling') {
    await insertAgentNote({
      userId: event.userId,
      kind: 'tell',
      body: `${senderName || 'Someone'}: ${decision.headline ?? subject}`,
      data: { subject, mailItemId: item.id },
    });
    return ok('told');
  }

  const summary = `Email from ${senderName || 'someone'}: “${subject}”`;
  const run = await createRun({
    userId: event.userId,
    source: 'routine',
    routineId: routine.id,
    request: `${routine.instruction}\n\nThe new email is in Gmail thread ${threadId}.`,
    triggerSummary:
      summary.length > SUMMARY_MAX_CHARS ? `${summary.slice(0, SUMMARY_MAX_CHARS - 1)}…` : summary,
  });
  await setMailItemRun(event.userId, item.id, run.id);
  await advance(run.id);
  return ok('run started');
}
