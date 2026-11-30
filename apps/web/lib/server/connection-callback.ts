import 'server-only';

import { getConnectionByExternalId, upsertConnection } from '@hikiuke/db/queries/connections';
import { getCalendarAddress } from '@hikiuke/integrations/calendar';
import { getOwnedAccountStatus } from '@hikiuke/integrations/composio';
import { getMailboxAddress } from '@hikiuke/integrations/gmail';
import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { suggestFromInbox } from '@/lib/server/inbox-suggestions';
import { routinesWaitingFor } from '@/lib/server/routine-connections';

/** Where the browser lands after a connect: the Connections page, or back inside the welcome steps. */
export type ConnectDestination = '/connections' | '/welcome';

/**
 * Composio sends the browser back with `status` and `connected_account_id`. Neither is trusted
 * alone: the attempt must be this user's pending one, and Composio must confirm the account is
 * ACTIVE and owned by this user (integrations/composio.md).
 */
export async function finishConnection(request: Request, destination: ConnectDestination) {
  const url = new URL(request.url);
  const step = destination === '/welcome' ? 'step=connect&' : '';
  const back = (query: string) =>
    NextResponse.redirect(new URL(`${destination}?${step}${query}`, process.env.BETTER_AUTH_URL));
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.redirect(new URL('/sign-in', process.env.BETTER_AUTH_URL));

  const accountId = url.searchParams.get('connected_account_id');
  if (!accountId) return back('error=missing');
  const attempt = await getConnectionByExternalId(session.user.id, accountId);
  if (!attempt) return back('error=unknown_attempt');
  if (url.searchParams.get('status') !== 'success') {
    await upsertConnection({
      userId: session.user.id,
      provider: attempt.provider,
      externalId: accountId,
      status: 'failed',
    });
    return back(`error=declined&provider=${attempt.provider}`);
  }

  const status = await getOwnedAccountStatus(session.user.id, attempt.provider, accountId);
  if (status !== 'ACTIVE') {
    await upsertConnection({
      userId: session.user.id,
      provider: attempt.provider,
      externalId: accountId,
      status: 'failed',
    });
    return back(`error=not_active&provider=${attempt.provider}`);
  }
  const target = { userId: session.user.id, connectedAccountId: accountId };
  // What the owner recognises the account by: its own address, read from the provider.
  const accountLabel =
    attempt.provider === 'gmail'
      ? await getMailboxAddress(target).catch(() => null)
      : attempt.provider === 'googlecalendar'
        ? await getCalendarAddress(target).catch(() => null)
        : null;
  await upsertConnection({
    userId: session.user.id,
    provider: attempt.provider,
    externalId: accountId,
    status: 'active',
    accountLabel,
  });
  // A first Gmail connection: suggest what to look after, from senders and subjects only.
  if (attempt.provider === 'gmail' && attempt.status !== 'active') {
    void suggestFromInbox(session.user.id, accountId).catch((error: unknown) =>
      console.warn('[suggestions] skipped', error instanceof Error ? error.message : error),
    );
  }
  // Routines paused when this account was disconnected are waiting: the page offers to resume.
  const waiting = await routinesWaitingFor(session.user.id, attempt.provider);
  return back(`connected=${attempt.provider}${waiting.length ? `&waiting=${waiting.length}` : ''}`);
}
