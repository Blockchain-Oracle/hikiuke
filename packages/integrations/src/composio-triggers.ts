/**
 * Composio triggers: new Gmail mail wakes the agent while every device is closed
 * (integrations/composio.md § Triggers). One webhook for the project, routed by our user id.
 */

import { composio } from './composio.ts';

export const GMAIL_NEW_MESSAGE = 'GMAIL_NEW_GMAIL_MESSAGE';

export interface TriggerCreated {
  readonly triggerId: string;
  /** "webhook" (realtime) or "poll"; the fallback reason says why when it polls. */
  readonly type: 'webhook' | 'poll';
  readonly fallbackReason: string | null;
}

export async function watchInbox(
  userId: string,
  connectedAccountId: string,
): Promise<TriggerCreated> {
  const created = await composio().triggers.create(userId, GMAIL_NEW_MESSAGE, {
    connectedAccountId,
    triggerConfig: { labelIds: 'INBOX' },
  });
  return {
    triggerId: created.triggerId,
    type: created.type,
    fallbackReason: created.fallbackReason,
  };
}

export async function stopWatching(triggerId: string): Promise<void> {
  await composio().triggers.delete(triggerId);
}

export interface WebhookEvent {
  /** The delivery id (`msg_…`): the dedupe key. Never the trigger instance id. */
  readonly deliveryId: string;
  readonly type: string;
  readonly triggerSlug: string | null;
  readonly userId: string | null;
  readonly connectedAccountId: string | null;
  readonly data: Record<string, unknown>;
}

/**
 * Verifies the signature (HMAC over id.timestamp.body, 300 s tolerance) and returns the event.
 * Throws when the signature is wrong or the secret is missing.
 */
export async function parseWebhook(request: Request): Promise<WebhookEvent> {
  const secret = process.env.COMPOSIO_WEBHOOK_SECRET;
  if (!secret) throw new Error('COMPOSIO_WEBHOOK_SECRET is not set');
  const parsed = await composio().triggers.parse(request, { verifySecret: secret });
  const raw = parsed.rawPayload as {
    id: string;
    type: string;
    metadata?: Record<string, unknown>;
    data?: Record<string, unknown>;
  };
  const metadata = raw.metadata ?? {};
  return {
    deliveryId: raw.id,
    type: raw.type,
    triggerSlug: typeof metadata.trigger_slug === 'string' ? metadata.trigger_slug : null,
    userId: typeof metadata.user_id === 'string' ? metadata.user_id : null,
    connectedAccountId:
      typeof metadata.connected_account_id === 'string' ? metadata.connected_account_id : null,
    data: raw.data ?? {},
  };
}

/** Points Composio at our webhook and returns the signing secret to store. Operator use only. */
export async function subscribeWebhook(webhookUrl: string) {
  const subscription = await composio().triggers.setWebhookSubscription({ webhookUrl });
  return subscription;
}
