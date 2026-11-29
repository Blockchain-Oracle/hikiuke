import { listConnections } from '@hikiuke/db/queries/connections';
import { getRoutineByTemplate, INBOX_TEMPLATE } from '@hikiuke/db/queries/routines';
import { getSettings } from '@hikiuke/db/queries/settings';
import type { Metadata } from 'next';
import { TimezoneSync } from '@/components/shell/timezone-sync';
import { UserProvider } from '@/components/shell/user-context';
import {
  WELCOME_STEPS,
  WelcomeFlow,
  type WelcomeInitial,
  type WelcomeStep,
} from '@/components/welcome/welcome-flow';
import type { WelcomeProvider } from '@/components/welcome/welcome-picks';
import { requireSession } from '@/lib/session';

export const metadata: Metadata = { title: 'Welcome' };

const WELCOME_PROVIDERS: readonly WelcomeProvider[] = ['gmail', 'googlecalendar'];

function toStep(value: string | undefined): WelcomeStep {
  return WELCOME_STEPS.includes(value as WelcomeStep) ? (value as WelcomeStep) : 'pick';
}

/** First run, outside the app shell: one question at a time, nothing else on screen. */
export default async function WelcomePage({
  searchParams,
}: {
  searchParams: Promise<{ step?: string; connected?: string; error?: string }>;
}) {
  const session = await requireSession();
  const userId = session.user.id;
  const [params, connections, inbox, digest, settings] = await Promise.all([
    searchParams,
    listConnections(userId),
    getRoutineByTemplate(userId, INBOX_TEMPLATE),
    getRoutineByTemplate(userId, 'daily_digest'),
    getSettings(userId),
  ]);

  const connected: WelcomeInitial['connected'] = {};
  for (const provider of WELCOME_PROVIDERS) {
    const row = connections.find((c) => c.provider === provider && c.status === 'active');
    if (row) connected[provider] = row.accountLabel ?? 'Connected';
  }

  const initial: WelcomeInitial = {
    step: toStep(params.step),
    connected,
    routinesOn: { inbox: inbox?.status === 'active', digest: digest?.status === 'active' },
    returned: { provider: params.connected ?? null, error: params.error ?? null },
  };

  return (
    <UserProvider
      user={{
        id: userId,
        name: session.user.name,
        email: session.user.email,
        image: session.user.image ?? null,
      }}
    >
      <WelcomeFlow initial={initial} />
      {/* A new account lands here before the app shell, and schedules run in its time zone. */}
      <TimezoneSync savedTimezone={settings?.timezone ?? null} />
    </UserProvider>
  );
}
