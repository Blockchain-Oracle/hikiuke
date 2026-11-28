import { queryKeys } from '@hikiuke/api-client/keys';
import { getSettings } from '@hikiuke/db/queries/settings';
import { getSummary } from '@hikiuke/db/queries/summary';
import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { AppHeader } from '@/components/shell/app-header';
import { AppSidebar } from '@/components/shell/app-sidebar';
import { LiveEvents } from '@/components/shell/live-events';
import { OfflineBanner } from '@/components/shell/offline-banner';
import { StoppedBanner } from '@/components/shell/stopped-banner';
import { TimezoneSync } from '@/components/shell/timezone-sync';
import { UserProvider } from '@/components/shell/user-context';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { getQueryClient } from '@/lib/query-client';
import { requireSession } from '@/lib/session';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await requireSession();
  const userId = session.user.id;
  const queryClient = getQueryClient();
  const [settings] = await Promise.all([
    getSettings(userId),
    queryClient.prefetchQuery({
      queryKey: queryKeys.summary(userId),
      queryFn: () => getSummary(userId),
    }),
  ]);
  const sidebarOpen = (await cookies()).get('sidebar_state')?.value !== 'false';

  return (
    <UserProvider
      user={{
        id: userId,
        name: session.user.name,
        email: session.user.email,
        image: session.user.image ?? null,
      }}
    >
      <HydrationBoundary state={dehydrate(queryClient)}>
        <SidebarProvider defaultOpen={sidebarOpen}>
          <AppSidebar />
          <SidebarInset>
            <OfflineBanner />
            <StoppedBanner />
            <AppHeader />
            <main className="flex flex-1 flex-col">{children}</main>
          </SidebarInset>
        </SidebarProvider>
      </HydrationBoundary>
      <TimezoneSync savedTimezone={settings?.timezone ?? null} />
      <LiveEvents />
    </UserProvider>
  );
}
