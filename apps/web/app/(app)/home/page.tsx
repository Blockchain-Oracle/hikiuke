import { modelProvider } from '@hikiuke/agent/model';
import { getSettings } from '@hikiuke/db/queries/settings';
import { getSummary } from '@hikiuke/db/queries/summary';
import { needsWelcome } from '@hikiuke/db/queries/welcome';
import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Composer } from '@/components/home/composer';
import { GettingStarted } from '@/components/home/getting-started';
import { HomeNeedsYou, HomeRecentRuns } from '@/components/home/home-live';
import { PageBody } from '@/components/page/page-header';
import { Section } from '@/components/page/section';
import { getQueryClient } from '@/lib/query-client';
import { guideCards } from '@/lib/server/guide-cards';
import { prefetchRuns } from '@/lib/server/prefetch';
import { requireSession } from '@/lib/session';

export const metadata: Metadata = { title: 'Home' };

function greeting(timezone: string): string {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: timezone }).format(
      new Date(),
    ),
  );
  if (hour < 5) return 'Still up';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export default async function HomePage() {
  const session = await requireSession();
  const userId = session.user.id;
  // A brand-new account gets the welcome steps first; anyone who has started goes straight in.
  if (await needsWelcome(userId)) redirect('/welcome');
  const queryClient = getQueryClient();
  const [settings, summary, cards] = await Promise.all([
    getSettings(userId),
    getSummary(userId),
    guideCards(userId),
    prefetchRuns(queryClient, userId),
  ]);
  const firstName = session.user.name.split(' ')[0] ?? session.user.name;

  const status =
    summary.needsYou > 0
      ? `${summary.needsYou} ${summary.needsYou === 1 ? 'thing needs' : 'things need'} you.`
      : 'Nothing needs you. Hand something over, or tell me what to look after.';

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <PageBody>
        <div className="space-y-10">
          <div className="space-y-6">
            <div className="space-y-1.5">
              <h1 className="text-[28px] leading-tight tracking-tight">
                {greeting(settings?.timezone ?? 'UTC')}, {firstName}
              </h1>
              <p className="text-[14px] text-muted-foreground">{status}</p>
            </div>
            <Composer
              disabledReason={modelProvider() ? null : 'No model key is set on this server yet.'}
            />
          </div>

          <HomeNeedsYou />
          <HomeRecentRuns />

          {cards.length > 0 && (
            <Section title="Get started">
              <GettingStarted cards={cards} />
            </Section>
          )}
        </div>
      </PageBody>
    </HydrationBoundary>
  );
}
