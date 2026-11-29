'use client';

import { useMutation } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import Image from 'next/image';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/web-api';
import { type PickId, PROVIDER_INFO, providersFor, type WelcomeProvider } from './welcome-picks';

const LOGO_SIZE = 20;

const WHY: Record<WelcomeProvider, { required: string; optional: string }> = {
  gmail: {
    required: 'Your picks read it. Nothing is sent without asking you first.',
    optional: 'Optional.',
  },
  googlecalendar: {
    required: 'Your picks read it.',
    optional: "Optional: the morning brief includes today's meetings.",
  },
};

/** Connect what the picked jobs use. Consent happens on Google's own page, then comes back here. */
export function ConnectStep({
  picks,
  connected,
}: {
  picks: readonly PickId[];
  connected: Partial<Record<WelcomeProvider, string>>;
}) {
  const connect = useMutation({
    mutationFn: (provider: WelcomeProvider) => api.connect(provider, 'welcome'),
    onSuccess: ({ redirectUrl }) => window.location.assign(redirectUrl),
    onError: (error) => toast.error("Couldn't start connecting", { description: error.message }),
  });

  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-card">
      {providersFor(picks).map(({ provider, required }) => {
        const info = PROVIDER_INFO[provider];
        const account = connected[provider];
        return (
          <li key={provider} className="flex items-center gap-3 px-4 py-3.5">
            <Image src={info.logo} alt="" width={LOGO_SIZE} height={LOGO_SIZE} />
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-medium">{info.name}</p>
              <p className="truncate text-[12.5px] text-muted-foreground">
                {account ?? (required ? WHY[provider].required : WHY[provider].optional)}
              </p>
            </div>
            {account ? (
              <span className="flex items-center gap-1 text-[12.5px] text-done">
                <Check className="size-3.5" /> Connected
              </span>
            ) : (
              <Button
                size="sm"
                variant={required ? 'default' : 'outline'}
                disabled={connect.isPending}
                onClick={() => connect.mutate(provider)}
              >
                {connect.isPending && connect.variables === provider ? 'Opening…' : 'Connect'}
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
