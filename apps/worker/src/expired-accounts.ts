/**
 * An account can expire while nobody is watching (Google revokes a token, a password changes).
 * When a tool fails because of that, the connection is marked expired and the owner gets one
 * "reconnect" notice and alert, the same as when Composio reports it by webhook.
 */

import { type AccountProvider, PROVIDER_NAME } from '@hikiuke/core/providers';
import { getActiveConnection, setConnectionStatus } from '@hikiuke/db/queries/connections';
import { insertNotice } from '@hikiuke/db/queries/notices';
import { ComposioToolError } from '@hikiuke/integrations/composio';
import { notify } from './notify.ts';

/** Which account each tool family runs against. */
const TOOL_ACCOUNTS: ReadonlyArray<readonly [RegExp, AccountProvider]> = [
  [/^gmail_|^send_email/, 'gmail'],
  [/^calendar_/, 'googlecalendar'],
];

interface ToolFailure {
  readonly toolName: string;
  readonly error: unknown;
}

function accountFor(toolName: string): AccountProvider | null {
  return TOOL_ACCOUNTS.find(([pattern]) => pattern.test(toolName))?.[1] ?? null;
}

/** `noted` is per run, so one job that hits the same expired account repeatedly says it once. */
export async function noteExpiredAccounts(
  run: { readonly id: string; readonly userId: string },
  failures: readonly ToolFailure[],
  noted: Set<AccountProvider>,
): Promise<void> {
  for (const failure of failures) {
    if (!(failure.error instanceof ComposioToolError) || failure.error.kind !== 'expired') continue;
    const provider = accountFor(failure.toolName);
    if (!provider || noted.has(provider)) continue;
    noted.add(provider);
    const connection = await getActiveConnection(run.userId, provider);
    if (!connection) continue;
    await setConnectionStatus(run.userId, connection.id, 'expired');
    const name = PROVIDER_NAME[provider];
    const body = `${name} stopped letting me in during a job. Reconnect it in Connections and I pick up where I left off.`;
    await insertNotice({
      userId: run.userId,
      runId: run.id,
      kind: 'reconnect',
      title: `${name} access expired`,
      body,
      fix: { kind: 'reconnect', provider },
    });
    await notify({
      userId: run.userId,
      kind: 'failure',
      tag: `reconnect-${provider}`,
      title: `${name} access expired`,
      body,
      url: '/connections',
    });
  }
}
