import { listConnections } from '@hikiuke/db/queries/connections';
import { manageInstallationUrl } from '@hikiuke/integrations/github';
import { NextResponse } from 'next/server';
import { withUser } from '@/lib/api';
import { routinesUsing } from '@/lib/server/routine-connections';

export const GET = withUser(async ({ userId }) => {
  // Pending attempts and failed ones are bookkeeping, not accounts.
  const rows = (await listConnections(userId)).filter(
    (c) => c.status === 'active' || c.status === 'expired',
  );
  const connections = await Promise.all(
    rows.map(async (c) => ({
      id: c.id,
      provider: c.provider,
      accountLabel: c.accountLabel,
      status: c.status,
      createdAt: c.createdAt,
      // What stops if this account goes: shown before Disconnect, not after.
      usedBy: await routinesUsing(userId, c.provider),
      manageUrl:
        c.provider === 'github' && c.status === 'active'
          ? manageInstallationUrl(c.externalId)
          : null,
    })),
  );
  return NextResponse.json({ connections });
});
