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
async function managedAuthConfigId(toolkit: string): Promise<string> {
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

/** Names the custom configs Hikiuke creates, so they're found again instead of duplicated. */
const OWN_KEY_CONFIG_NAME = 'Hikiuke: the person brings their own key';

/**
 * An auth config with no credentials of ours: Composio's hosted page asks each person for their own
 * key (and says where to find it), so no key is ever shared between people or stored by Hikiuke.
 */
async function ownKeyAuthConfigId(toolkit: string, scheme: KeyScheme): Promise<string> {
  const existing = await composio().authConfigs.list({ toolkit, isComposioManaged: false });
  const found = existing.items.find(
    (item) => item.status === 'ENABLED' && item.name === OWN_KEY_CONFIG_NAME,
  );
  if (found) return found.id;
  const created = await composio().authConfigs.create(toolkit, {
    type: 'use_custom_auth',
    name: OWN_KEY_CONFIG_NAME,
    authScheme: scheme,
    credentials: {},
  } as never);
  return created.id;
}

/** Starts the provider's consent screen, or Composio's page that asks for the person's own key. */
export async function startConnection(
  userId: string,
  toolkit: string,
  callbackUrl: string,
  keyScheme: KeyScheme | null = null,
): Promise<ConnectionStart> {
  const authConfigId = keyScheme
    ? await ownKeyAuthConfigId(toolkit, keyScheme)
    : await managedAuthConfigId(toolkit);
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
  toolkit: string,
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

/** An app anyone can connect in one step: Composio holds the OAuth app, or it needs no account. */
export interface CatalogueApp {
  readonly slug: string;
  readonly name: string;
  readonly logo: string | null;
  readonly description: string;
  readonly categories: readonly string[];
  readonly toolsCount: number;
  /**
   * 'managed': one-click sign-in at the provider; 'key': the person pastes their own API key on
   * Composio's page (it says where to find it); 'none': nothing to connect.
   */
  readonly auth: CatalogueAuth;
  /** For 'key' apps: which kind of key Composio's page asks for. */
  readonly keyScheme: KeyScheme | null;
}

const CATALOGUE_LIMIT = 1000;
const CATALOGUE_TTL_MS = 24 * 60 * 60 * 1000;
let catalogue: { at: number; apps: CatalogueApp[] } | null = null;

interface RawToolkit {
  slug: string;
  name: string;
  meta?: {
    logo?: string;
    description?: string;
    toolsCount?: number;
    categories?: Array<{ name: string }>;
  };
  composioManagedAuthSchemes?: string[];
  authSchemes?: string[];
  noAuth?: boolean;
}

export type CatalogueAuth = 'managed' | 'key' | 'none';

/** Schemes where the person supplies a key of their own, which Composio's hosted page collects. */
const KEY_SCHEMES = ['API_KEY', 'BEARER_TOKEN'] as const;
export type KeyScheme = (typeof KEY_SCHEMES)[number];

function authOf(t: RawToolkit): CatalogueAuth | null {
  if (t.noAuth) return 'none';
  if ((t.composioManagedAuthSchemes ?? []).length > 0) return 'managed';
  if ((t.authSchemes ?? []).some((s) => (KEY_SCHEMES as readonly string[]).includes(s)))
    return 'key';
  // OAuth with no Composio-managed app would need our own app registration: not offered.
  return null;
}

/**
 * Every app our users can connect, most used first: one-click sign-in, the person's own API key,
 * or nothing to connect. Cached for a day: the catalogue changes rarely and the Connections page
 * shouldn't wait on it.
 */
export async function listCatalogueApps(): Promise<CatalogueApp[]> {
  if (catalogue && Date.now() - catalogue.at < CATALOGUE_TTL_MS) return catalogue.apps;
  const raw = (await composio().toolkits.get({
    sortBy: 'usage',
    limit: CATALOGUE_LIMIT,
  })) as unknown as RawToolkit[];
  const apps = raw.flatMap<CatalogueApp>((t) => {
    const auth = authOf(t);
    if (t.slug === 'composio' || !auth) return [];
    return [
      {
        slug: t.slug,
        name: t.name,
        logo: t.meta?.logo ?? null,
        description: (t.meta?.description ?? '').slice(0, 160),
        categories: (t.meta?.categories ?? []).map((c) => c.name),
        toolsCount: t.meta?.toolsCount ?? 0,
        auth,
        keyScheme:
          auth === 'key'
            ? (KEY_SCHEMES.find((k) => (t.authSchemes ?? []).includes(k)) ?? null)
            : null,
      },
    ];
  });
  catalogue = { at: Date.now(), apps };
  return apps;
}

/** One action an app offers, with what Composio says it does to the outside world. */
export interface AppAction {
  readonly slug: string;
  readonly name: string;
  readonly description: string;
  readonly readOnly: boolean;
  readonly destructive: boolean;
  readonly required: readonly string[];
  readonly parameters: Record<string, unknown>;
}

/** How many actions a plain listing returns; big apps (Slack 174, HubSpot 355) need a search. */
const APP_ACTIONS_LIMIT = 60;
const APP_SEARCH_LIMIT = 25;
const appActions = new Map<string, { at: number; actions: AppAction[] }>();

interface RawTool {
  slug: string;
  name: string;
  description?: string;
  tags?: string[];
  toolkit?: { slug?: string };
  inputParameters?: { required?: string[]; properties?: Record<string, unknown> };
}

function toAction(t: RawTool): AppAction {
  const tags = t.tags ?? [];
  return {
    slug: t.slug,
    name: t.name,
    description: (t.description ?? '').slice(0, 300),
    readOnly: tags.includes('readOnlyHint'),
    destructive: tags.includes('destructiveHint'),
    required: t.inputParameters?.required ?? [],
    parameters: t.inputParameters?.properties ?? {},
  };
}

async function cachedActions(key: string, load: () => Promise<RawTool[]>): Promise<AppAction[]> {
  const cached = appActions.get(key);
  if (cached && Date.now() - cached.at < CATALOGUE_TTL_MS) return cached.actions;
  const actions = (await load()).map(toAction);
  appActions.set(key, { at: Date.now(), actions });
  return actions;
}

/**
 * What one app can do, cached for a day like the catalogue. With words, Composio's own search
 * finds the actions that match by meaning across all of the app's actions, not just the first 60.
 */
export async function listAppActions(app: string, search?: string): Promise<AppAction[]> {
  const words = search?.trim();
  return cachedActions(
    `${app}:${words?.toLowerCase() ?? ''}`,
    async () =>
      (await composio().tools.getRawComposioTools(
        words
          ? { toolkits: [app], search: words, limit: APP_SEARCH_LIMIT }
          : { toolkits: [app], limit: APP_ACTIONS_LIMIT },
      )) as unknown as RawTool[],
  );
}

/** One action by its exact slug, only if it belongs to that app. */
export async function getAppAction(app: string, slug: string): Promise<AppAction | null> {
  const [action] = await cachedActions(`${app}#${slug}`, async () => {
    const raw = (await composio().tools.getRawComposioTools({
      tools: [slug],
    })) as unknown as RawTool[];
    // Never run another app's action under this app's connection.
    return raw.filter(
      (t) =>
        t.slug === slug &&
        (t.toolkit?.slug ? t.toolkit.slug === app : slug.toLowerCase().startsWith(`${app}_`)),
    );
  });
  return action ?? null;
}
