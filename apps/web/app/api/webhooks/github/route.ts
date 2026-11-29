import { findConnectionForWebhook, setConnectionStatus } from '@hikiuke/db/queries/connections';
import { insertNotice } from '@hikiuke/db/queries/notices';
import { claimDelivery } from '@hikiuke/db/queries/routines';
import { verifyWebhook } from '@hikiuke/integrations/github';
import { NextResponse } from 'next/server';
import { afterDisconnect } from '@/lib/server/routine-connections';

const ok = (note: string) => NextResponse.json({ ok: true, note });

interface InstallationEvent {
  action?: string;
  installation?: { id?: number; account?: { login?: string } };
}

/**
 * The app was removed or suspended on GitHub: the connection stops, routines that need it pause,
 * and the owner is told in Needs you, so nothing quietly stops reviewing.
 */
async function handleInstallation(event: InstallationEvent) {
  if (event.action !== 'deleted' && event.action !== 'suspend') return ok('ignored');
  const installationId = event.installation?.id;
  if (!installationId) return ok('no installation');
  const connection = await findConnectionForWebhook('github', String(installationId));
  if (connection?.status !== 'active') return ok('not connected');
  await setConnectionStatus(connection.userId, connection.id, 'revoked');
  const paused = await afterDisconnect(connection.userId, connection);
  await insertNotice({
    userId: connection.userId,
    kind: 'reconnect',
    title: event.action === 'deleted' ? 'GitHub app removed' : 'GitHub app suspended',
    body: `Hikiuke can no longer see ${connection.accountLabel ?? 'your'} repositories on GitHub.${
      paused.length ? ` Paused: ${paused.map((r) => r.name).join(', ')}.` : ''
    } Connect GitHub again to pick up where I left off.`,
    fix: { kind: 'reconnect', provider: 'github' },
  });
  return ok(`marked ${event.action}`);
}

/**
 * GitHub's webhook for the Hikiuke app. The signature is checked against the app's secret before
 * the body is parsed, and each delivery is handled once.
 */
export async function POST(request: Request) {
  const payload = await request.text();
  const valid = await verifyWebhook(payload, request.headers.get('x-hub-signature-256')).catch(
    () => false,
  );
  if (!valid) return NextResponse.json({ error: 'invalid signature' }, { status: 401 });
  const deliveryId = request.headers.get('x-github-delivery');
  if (!deliveryId) return ok('no delivery id');
  if (!(await claimDelivery('github', deliveryId))) return ok('duplicate');

  const name = request.headers.get('x-github-event');
  if (name === 'ping') return ok('pong');
  if (name === 'installation') return handleInstallation(JSON.parse(payload) as InstallationEvent);
  return ok(`not handled yet: ${name}`);
}
