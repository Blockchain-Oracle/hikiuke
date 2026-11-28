import { NextResponse } from 'next/server';
import { apiError, withUser } from '@/lib/api';

/** The VAPID public key browsers subscribe with. Read at runtime, so no rebuild is needed. */
export const GET = withUser(async () => {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  if (!publicKey)
    return apiError(503, 'no_push', 'Alerts are not set up on this server (VAPID keys missing).');
  return NextResponse.json({ publicKey });
});
