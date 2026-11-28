import {
  getActiveConnection,
  listConnections,
  setConnectionStatus,
} from '@hikiuke/db/queries/connections';
import { getControls } from '@hikiuke/db/queries/controls';
import { insertNotice } from '@hikiuke/db/queries/notices';
import { claimDelivery, getRoutineByTemplate, INBOX_TEMPLATE } from '@hikiuke/db/queries/routines';
import { createRun } from '@hikiuke/db/queries/runs';
import {
  GMAIL_NEW_MESSAGE,
  parseWebhook,
  type WebhookEvent,
} from '@hikiuke/integrations/composio-triggers';
import { NextResponse } from 'next/server';
import { advance } from '@/lib/server/queue';

const SUMMARY_MAX_CHARS = 90;
const ok = (note: string) => NextResponse.json({ ok: true, note });

function field(data: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = data[key];
    if (typeof value === 'string' && value.length > 0) return value;
  }
  return '';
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
  const summary = `Email from ${senderName || 'someone'}: “${subject}”`;
  const run = await createRun({
    userId: event.userId,
    source: 'routine',
    routineId: routine.id,
    request: `${routine.instruction}\n\nThe new email is in Gmail thread ${threadId}.`,
    triggerSummary:
      summary.length > SUMMARY_MAX_CHARS ? `${summary.slice(0, SUMMARY_MAX_CHARS - 1)}…` : summary,
  });
  await advance(run.id);
  return ok('run started');
}
