import { getSettings } from '@hikiuke/db/queries/settings';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import {
  isSignInProvider,
  SIGN_IN_PROVIDERS,
  type SignInProvider,
} from '@/components/auth/provider-logo';
import { PageBody, PageHeader } from '@/components/page/page-header';
import { AlertsSetting } from '@/components/settings/alerts-setting';
import { AppearanceSetting } from '@/components/settings/appearance-setting';
import { AuthoritySetting } from '@/components/settings/authority-setting';
import { RecipientsSetting } from '@/components/settings/recipients-setting';
import { SessionsSetting } from '@/components/settings/sessions-setting';
import {
  type SignInMethod,
  SignInMethodsSetting,
} from '@/components/settings/sign-in-methods-setting';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { auth } from '@/lib/auth';
import { hasGitHubSignIn, hasGoogleSignIn } from '@/lib/env';
import { requireSession } from '@/lib/session';

export const metadata: Metadata = { title: 'Settings' };

function Row({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-0.5">
        <p className="text-[14px] font-medium">{label}</p>
        {hint && <p className="text-[13px] text-muted-foreground">{hint}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

const ENABLED: Record<SignInProvider, boolean> = {
  google: hasGoogleSignIn,
  github: hasGitHubSignIn,
};

/** Every provider this copy of Hikiuke offers, plus any already added that has since been switched off. */
async function signInMethods(): Promise<SignInMethod[]> {
  const accounts = await auth.api.listUserAccounts({ headers: await headers() });
  return SIGN_IN_PROVIDERS.flatMap((provider) => {
    const account = accounts.find((a) => a.providerId === provider);
    if (!account && !ENABLED[provider]) return [];
    return [
      {
        provider,
        accountId: account?.id ?? null,
        addedAt: account ? new Date(account.createdAt).toISOString() : null,
      },
    ];
  });
}

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ added?: string }>;
}) {
  const session = await requireSession();
  const [settings, methods, { added }] = await Promise.all([
    getSettings(session.user.id),
    signInMethods(),
    searchParams,
  ]);
  const user = session.user;

  return (
    <PageBody>
      <PageHeader
        title="Settings"
        description="Your account, what your agent may do, and how Hikiuke looks."
      />
      <div className="divide-y divide-border rounded-xl border border-border bg-card">
        <Row label="Account" hint="From the account you signed in with.">
          <div className="flex items-center gap-3">
            <Avatar className="size-8 rounded-lg">
              {user.image && <AvatarImage src={user.image} alt="" />}
              <AvatarFallback className="rounded-lg text-xs">
                {user.name.slice(0, 1)}
              </AvatarFallback>
            </Avatar>
            <div className="text-right">
              <p className="text-[13px] font-medium">{user.name}</p>
              <p className="text-[12px] text-muted-foreground">{user.email}</p>
            </div>
          </div>
        </Row>
        <Row label="Sign-in methods" hint="Ways into this account. Keep at least one.">
          <SignInMethodsSetting
            methods={methods}
            justAdded={isSignInProvider(added) ? added : null}
          />
        </Row>
        <Row label="Timezone" hint="Schedules and the daily digest run in this time.">
          <span className="font-mono text-[13px]">{settings?.timezone ?? 'UTC'}</span>
        </Row>
        <div id="alerts">
          <Row
            label="Alerts on this device"
            hint="When something needs you, this device says so, even with Hikiuke closed. Tapping opens that exact decision."
          >
            <AlertsSetting />
          </Row>
        </div>
        <Row label="Appearance">
          <AppearanceSetting />
        </Row>
        <Row label="Sessions" hint="Sign out on every device, including phones.">
          <SessionsSetting />
        </Row>
      </div>
      <h2 className="mt-10 mb-3 font-mono text-[11px] uppercase tracking-[0.08em] text-text-3">
        What your agent may do
      </h2>
      <div className="divide-y divide-border rounded-xl border border-border bg-card">
        <Row
          label="Sending email"
          hint="Alone means it replies without asking, but only to people you've written to before. Anyone new always asks."
        >
          <AuthoritySetting
            kind="send_email"
            choices={[
              { level: 'ask', label: 'Ask me first' },
              { level: 'known', label: 'Alone for people I know' },
              { level: 'never', label: 'Never' },
            ]}
          />
        </Row>
        <Row
          label="Changing your calendar"
          hint="Adding or moving events, and whether guests get an email."
        >
          <AuthoritySetting
            kind="calendar_write"
            choices={[
              { level: 'ask', label: 'Ask me first' },
              { level: 'never', label: 'Never' },
            ]}
          />
        </Row>
        <Row
          label="Posting on GitHub"
          hint="Reviews and comments on pull requests (a review is tied to the commit I tested). Never an approval or a merge."
        >
          <AuthoritySetting
            kind="github_review"
            choices={[
              { level: 'ask', label: 'Ask me first' },
              { level: 'alone', label: 'Post alone' },
              { level: 'never', label: 'Never' },
            ]}
          />
        </Row>
        <RecipientsSetting />
      </div>
    </PageBody>
  );
}
