/**
 * Composio: each owner's own Gmail, Calendar, Drive and Slack (integrations/composio.md).
 * We call tools directly with a pinned toolkit version; our own approval gate decides what runs.
 * Composio's user id is our user id (an opaque random string, not personal data).
 */

import { Composio } from '@composio/core';
import type { AccountProvider } from '@hikiuke/core/providers';

/** Toolkit versions this code was written against. Bump deliberately, never "latest". */
const TOOLKIT_VERSIONS: Partial<Record<AccountProvider, string>> = {
  gmail: '20261120_00',
  googlecalendar: '20261125_00',
};

let client: Composio | null = null;

export function isComposioConfigured(): boolean {
  return Boolean(process.env.COMPOSIO_API_KEY);
}

export function composio(): Composio {
  if (!process.env.COMPOSIO_API_KEY) {
    throw new Error('COMPOSIO_API_KEY is not set. Accounts like Gmail need it.');
  }
  client ??= new Composio({
    apiKey: process.env.COMPOSIO_API_KEY,
    toolkitVersions: TOOLKIT_VERSIONS,
    allowTracking: false,
  });
  return client;
}

/** Why a tool call failed, in the terms the product acts on. */
export type ToolFailureKind = 'expired' | 'rejected' | 'unknown';

const EXPIRED_PATTERN = /invalid_grant|expired|unauthori[sz]ed|401|revoked|reauth/i;
const UNKNOWN_OUTCOME_PATTERN =
  /timeout|timed out|ETIMEDOUT|ECONNRESET|socket hang up|5\d\d|fetch failed/i;

export class ComposioToolError extends Error {
  constructor(
    message: string,
    readonly kind: ToolFailureKind,
  ) {
    super(message);
    this.name = 'ComposioToolError';
  }
}

function classify(message: string): ToolFailureKind {
  if (EXPIRED_PATTERN.test(message)) return 'expired';
  if (UNKNOWN_OUTCOME_PATTERN.test(message)) return 'unknown';
  return 'rejected';
}

export interface ToolTarget {
  readonly userId: string;
  readonly connectedAccountId: string;
}

/** Runs one Composio tool for one owner's account and returns its data, or throws a classified error. */
export async function runTool(
  slug: string,
  target: ToolTarget,
  args: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  let response: Awaited<ReturnType<Composio['tools']['execute']>>;
  try {
    response = await composio().tools.execute(slug, {
      userId: target.userId,
      connectedAccountId: target.connectedAccountId,
      arguments: args,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new ComposioToolError(message, classify(message));
  }
  if (!response.successful) {
    const message = response.error ?? `${slug} failed`;
    throw new ComposioToolError(message, classify(message));
  }
  return response.data;
}

/** The Composio-managed auth config for a toolkit, created on first use. */
async function managedAuthConfigId(toolkit: AccountProvider): Promise<string> {
  const existing = await composio().authConfigs.list({ toolkit, isComposioManaged: true });
  const enabled = existing.items.find((item) => item.status === 'ENABLED');
  if (enabled) return enabled.id;
  const created = await composio().authConfigs.create(toolkit, {
    type: 'use_composio_managed_auth',
  });
  return created.id;
}

export interface ConnectionStart {
  readonly connectedAccountId: string;
  readonly redirectUrl: string;
}

/** Starts the provider's consent screen. The callback is verified with `getConnectedAccount`. */
export async function startConnection(
  userId: string,
  toolkit: AccountProvider,
  callbackUrl: string,
): Promise<ConnectionStart> {
  const authConfigId = await managedAuthConfigId(toolkit);
  const request = await composio().connectedAccounts.link(userId, authConfigId, { callbackUrl });
  if (!request.redirectUrl) throw new Error('Composio returned no consent link.');
  return { connectedAccountId: request.id, redirectUrl: request.redirectUrl };
}

export type ComposioAccountStatus =
  | 'INITIALIZING'
  | 'INITIATED'
  | 'ACTIVE'
  | 'FAILED'
  | 'EXPIRED'
  | 'INACTIVE'
  | 'REVOKED';

/**
 * The account's status, but only if it belongs to this user and toolkit. A callback's query string
 * proves nothing on its own (integrations/composio.md, "Do not trust the callback query alone").
 */
export async function getOwnedAccountStatus(
  userId: string,
  toolkit: AccountProvider,
  connectedAccountId: string,
): Promise<ComposioAccountStatus | null> {
  const page = await composio().connectedAccounts.list({
    userIds: [userId],
    toolkitSlugs: [toolkit],
    limit: 100,
    orderBy: 'updated_at',
  });
  const match = page.items.find((item) => item.id === connectedAccountId);
  return match ? (match.status as ComposioAccountStatus) : null;
}

/** Removes the connection and revokes Hikiuke's access at the provider. */
export async function deleteConnectedAccount(connectedAccountId: string): Promise<void> {
  await composio().connectedAccounts.delete(connectedAccountId);
}
