import { listConnections } from '@hikiuke/db/queries/connections';
import { NextResponse } from 'next/server';
import { withUser } from '@/lib/api';

export const GET = withUser(async ({ userId }) => {
  const rows = await listConnections(userId);
  return NextResponse.json({
    connections: rows
      .filter((c) => c.status !== 'revoked')
      .map((c) => ({
        id: c.id,
        provider: c.provider,
        accountLabel: c.accountLabel,
        status: c.status,
        createdAt: c.createdAt,
      })),
  });
});
