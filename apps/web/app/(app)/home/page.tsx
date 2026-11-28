import { getSettings } from '@hikiuke/db/queries/settings';
import { getSummary } from '@hikiuke/db/queries/summary';
import { CircleCheck, Moon } from 'lucide-react';
import type { Metadata } from 'next';
import { Composer } from '@/components/home/composer';
import { GettingStarted } from '@/components/home/getting-started';
import { EmptyState } from '@/components/page/empty-state';
import { PageBody } from '@/components/page/page-header';
import { Section } from '@/components/page/section';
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
  const [settings, summary] = await Promise.all([getSettings(userId), getSummary(userId)]);
  const firstName = session.user.name.split(' ')[0] ?? session.user.name;

  const status =
    summary.needsYou > 0
      ? `${summary.needsYou} ${summary.needsYou === 1 ? 'thing needs' : 'things need'} you.`
      : 'Nothing needs you. Hand something over, or tell me what to look after.';

  return (
    <PageBody>
      <div className="space-y-10">
        <div className="space-y-6">
          <div className="space-y-1.5">
            <h1 className="text-[28px] leading-tight tracking-tight">
              {greeting(settings?.timezone ?? 'UTC')}, {firstName}
            </h1>
            <p className="text-[14px] text-muted-foreground">{status}</p>
          </div>
          <Composer disabledReason="Hand-over switches on in the next update" />
        </div>

        <Section title="Needs you" count={summary.needsYou} tone="needs-you">
          <EmptyState
            compact
            icon={CircleCheck}
            title="Nothing needs you"
            body="Decisions, sign-ins and questions show up here and on your phone."
          />
        </Section>

        <Section title="While you were away">
          <EmptyState
            compact
            icon={Moon}
            title="Nothing has run yet"
            body="What I finish while you're away gathers here, linked to what I touched."
          />
        </Section>

        <Section title="Get started">
          <GettingStarted />
        </Section>
      </div>
    </PageBody>
  );
}
