'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';

export function SessionsSetting() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function signOutEverywhere() {
    setPending(true);
    const result = await authClient.revokeSessions();
    setPending(false);
    if (result.error) {
      toast.error("Couldn't sign out other devices", { description: result.error.message });
      return;
    }
    router.replace('/sign-in');
  }

  return (
    <Button variant="outline" size="sm" disabled={pending} onClick={signOutEverywhere}>
      {pending ? 'Signing out…' : 'Sign out everywhere'}
    </Button>
  );
}
