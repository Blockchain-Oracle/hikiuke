import { queryKeys } from '@hikiuke/api-client/keys';
import { sanitizeAppearance } from '@hikiuke/core/appearance';
import { TRIAL_LIFETIME_MS } from '@hikiuke/core/constants';
import { getSettings } from '@hikiuke/db/queries/settings';
import { getSummary } from '@hikiuke/db/queries/summary';
import { ensureAgentThread, listThreads } from '@hikiuke/db/queries/threads';
import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import { type ReactNode, Suspense } from 'react';
import { MessengerFrame } from '@/components/messenger/messenger-frame';
import { SettingsProvider } from '@/components/messenger/settings/settings-context';
import { LiveEvents } from '@/components/shell/live-events';
import { TimezoneSync } from '@/components/shell/timezone-sync';
import { UserProvider } from '@/components/shell/user-context';
import { AppearanceProvider } from '@/lib/appearance/provider';
import { hasGitHubSignIn, hasGoogleSignIn } from '@/lib/env';
import { getQueryClient } from '@/lib/query-client';
import { threadListView } from '@/lib/server/threads';
import { requireSession } from '@/lib/session';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await requireSession();
  const userId = session.user.id;
  const queryClient = getQueryClient();
  await ensureAgentThread(userId);
  const [settings] = await Promise.all([
    getSettings(userId),
    queryClient.prefetchQuery({
      queryKey: queryKeys.summary(userId),
      queryFn: () => getSummary(userId),
    }),
    queryClient.prefetchQuery({
      queryKey: queryKeys.threads(userId),
      queryFn: async () => ({ threads: (await listThreads(userId)).map(threadListView) }),
    }),
  ]);

  return (
    <UserProvider
      user={{
        id: userId,
        name: session.user.name,
        email: session.user.email,
        image: session.user.image ?? null,
        timeZone: settings?.timezone ?? 'UTC',
        trialEndsAt: (session.user as { isAnonymous?: boolean | null }).isAnonymous
          ? new Date(new Date(session.user.createdAt).getTime() + TRIAL_LIFETIME_MS).toISOString()
          : null,
        signInProviders: [
          ...(hasGoogleSignIn ? (['google'] as const) : []),
          ...(hasGitHubSignIn ? (['github'] as const) : []),
        ],
      }}
    >
      <AppearanceProvider initial={sanitizeAppearance(settings?.appearance)}>
        <HydrationBoundary state={dehydrate(queryClient)}>
          <Suspense>
            <SettingsProvider>
              <div className="wallpaper" aria-hidden="true" />
              <MessengerFrame>{children}</MessengerFrame>
            </SettingsProvider>
          </Suspense>
        </HydrationBoundary>
      </AppearanceProvider>
      <TimezoneSync savedTimezone={settings?.timezone ?? null} />
      <LiveEvents />
    </UserProvider>
  );
}
