import 'server-only';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth, type Session } from './auth.ts';

/** For server components and pages inside the app: signed in, or off to sign-in. */
export async function requireSession(): Promise<Session> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect('/sign-in');
  return session;
}

export async function optionalSession(): Promise<Session | null> {
  return auth.api.getSession({ headers: await headers() });
}
