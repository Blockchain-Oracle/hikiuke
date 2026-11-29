'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { ProviderLogo, type SignInProvider } from '@/components/auth/provider-logo';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';

type Provider = SignInProvider;

const LABEL: Record<Provider, string> = {
  google: 'Continue with Google',
  github: 'Continue with GitHub',
};

export function SocialSignIn({ providers }: { providers: Provider[] }) {
  const [pending, setPending] = useState<Provider | null>(null);

  async function signIn(provider: Provider) {
    setPending(provider);
    const result = await authClient.signIn.social({ provider, callbackURL: '/home' });
    if (result.error) {
      setPending(null);
      toast.error("Couldn't start sign-in", { description: result.error.message });
    }
  }

  return (
    <div className="flex flex-col gap-2.5">
      {providers.map((provider) => (
        <Button
          key={provider}
          variant="outline"
          size="lg"
          className="h-11 justify-center gap-2.5 rounded-full bg-card text-[14px]"
          disabled={pending !== null}
          onClick={() => signIn(provider)}
        >
          <ProviderLogo provider={provider} />
          {pending === provider ? 'Opening…' : LABEL[provider]}
        </Button>
      ))}
    </div>
  );
}
