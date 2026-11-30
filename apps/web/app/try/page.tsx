import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { TryStart } from '@/components/try/try-start';
import { auth } from '@/lib/auth';

export const metadata: Metadata = { title: 'Try it now' };

/** Try it now (messenger.md §8): no sign-up. Someone already signed in goes straight in. */
export default async function TryPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session) redirect('/home');
  return <TryStart />;
}
