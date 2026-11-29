import { markWelcomed } from '@hikiuke/db/queries/welcome';
import { NextResponse } from 'next/server';
import { withUser } from '@/lib/api';

/** The welcome steps are finished or skipped; Home is where this account goes from now on. */
export const POST = withUser(async ({ userId }) => {
  await markWelcomed(userId);
  return NextResponse.json({ ok: true });
});
