'use client';

import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Bell,
  BookOpen,
  Database,
  FileText,
  LogOut,
  Mail,
  Palette,
  Phone,
  Plug,
  Repeat,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { type ReactNode, Suspense, useState } from 'react';
import { isSignInProvider } from '@/components/auth/provider-logo';
import { ConnectionsView } from '@/components/connections/connections-view';
import { RoutinesView } from '@/components/routines/routines-view';
import { AlertsSetting } from '@/components/settings/alerts-setting';
import { AuthoritySetting } from '@/components/settings/authority-setting';
import { NameSetting } from '@/components/settings/name-setting';
import { RecipientsSetting } from '@/components/settings/recipients-setting';
import { SessionsSetting } from '@/components/settings/sessions-setting';
import {
  type SignInMethod,
  SignInMethodsSetting,
} from '@/components/settings/sign-in-methods-setting';
import { useUser } from '@/components/shell/user-context';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { authClient } from '@/lib/auth-client';
import { setSoundsEnabled, soundsEnabled } from '@/lib/sounds';
import { AppCatalogue } from './app-catalogue';
import { AppearancePage } from './appearance-page';
import { CallsPage } from './calls-page';
import { DeleteAccount } from './delete-account';
import { type SettingsPage, useSettingsStack } from './settings-context';
import { ControlRow, Group, SettingsRow } from './settings-ui';

const TITLES: Record<SettingsPage, string> = {
  root: 'Settings',
  appearance: 'Appearance',
  notifications: 'Notifications and sounds',
  calls: 'Calls',
  connections: 'Connections',
  apps: 'Add apps',
  routines: 'Routines',
  authority: 'What it may do alone',
  recipients: 'Allowed recipients',
  account: 'Account',
  data: 'Data and traces',
};

function RootPage() {
  const user = useUser();
  const { push } = useSettingsStack();
  const router = useRouter();
  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center pt-2 pb-3 text-center">
        <Avatar className="size-24">
          {user.image && <AvatarImage src={user.image} alt="" />}
          <AvatarFallback className="bg-[var(--accent-color)] text-3xl text-white">
            {user.name.slice(0, 1)}
          </AvatarFallback>
        </Avatar>
        <p className="mt-3 text-[20px] font-semibold">{user.name}</p>
        <p className="text-[14px] text-muted-foreground">{user.email}</p>
      </div>
      <Group>
        <SettingsRow
          icon={UserRound}
          colour="bg-sky-500"
          title="Account"
          hint="Your name, sign-in methods, devices, delete"
          onClick={() => push('account')}
        />
        <SettingsRow
          icon={Palette}
          colour="bg-orange-500"
          title="Appearance"
          hint="Theme, wallpaper, text size"
          onClick={() => push('appearance')}
        />
        <SettingsRow
          icon={Bell}
          colour="bg-rose-500"
          title="Notifications and sounds"
          hint="Alerts on this device, sounds"
          onClick={() => push('notifications')}
        />
        <SettingsRow
          icon={Phone}
          colour="bg-green-500"
          title="Calls"
          hint="Your number and the voice Hikiuke speaks with"
          onClick={() => push('calls')}
        />
      </Group>
      <Group>
        <SettingsRow
          icon={Plug}
          colour="bg-emerald-500"
          title="Connections"
          hint="Gmail, Calendar, GitHub"
          onClick={() => push('connections')}
        />
        <SettingsRow
          icon={Repeat}
          colour="bg-violet-500"
          title="Routines"
          hint="Jobs that run by themselves"
          onClick={() => push('routines')}
        />
        <SettingsRow
          icon={ShieldCheck}
          colour="bg-teal-500"
          title="What it may do alone"
          hint="Ask first, alone, or never"
          onClick={() => push('authority')}
        />
        <SettingsRow
          icon={Mail}
          colour="bg-blue-500"
          title="Allowed recipients"
          hint="Who it may ever write to"
          onClick={() => push('recipients')}
        />
      </Group>
      <Group>
        <SettingsRow
          icon={Database}
          colour="bg-slate-500"
          title="Data and traces"
          hint="Exports and the Trap Pack"
          onClick={() => push('data')}
        />
        <SettingsRow
          icon={BookOpen}
          colour="bg-indigo-500"
          title="Privacy"
          onClick={() => router.push('/privacy')}
        />
        <SettingsRow
          icon={FileText}
          colour="bg-zinc-500"
          title="Terms"
          onClick={() => router.push('/terms')}
        />
      </Group>
      <Group>
        <button
          type="button"
          onClick={async () => {
            await authClient.signOut();
            router.push('/sign-in');
          }}
          className="flex w-full items-center gap-3.5 px-3 py-3 text-left text-[15px] font-medium text-failed hover:bg-foreground/[0.04]"
        >
          <LogOut className="size-5" />
          Sign out
        </button>
      </Group>
    </div>
  );
}

function NotificationsPage() {
  const [sounds, setSounds] = useState(soundsEnabled);
  return (
    <div className="space-y-4">
      <Group>
        <ControlRow
          label="Alerts on this device"
          hint="When something needs you, this device says so even with Hikiuke closed. Tapping opens that exact decision."
        >
          <AlertsSetting />
        </ControlRow>
      </Group>
      <Group>
        <div className="flex items-center justify-between gap-4 px-3.5 py-3">
          <span>
            <span className="block text-[15px] font-medium">Sounds</span>
            <span className="block text-[13px] text-muted-foreground">
              A soft sound when you send, when your agent answers, and when something needs you.
            </span>
          </span>
          <Switch
            aria-label="Sounds"
            checked={sounds}
            onCheckedChange={(on) => {
              setSoundsEnabled(on);
              setSounds(on);
            }}
          />
        </div>
      </Group>
    </div>
  );
}

function AuthorityPage() {
  return (
    <div className="space-y-4">
      <p className="px-3 text-[13.5px] leading-snug text-muted-foreground">
        Paying, deleting and writing to someone new always ask, whatever you choose here. That rule
        lives on the server.
      </p>
      <Group>
        <ControlRow
          label="Sending email"
          hint="Alone means it replies without asking, but only to people you've written to before."
        >
          <AuthoritySetting
            kind="send_email"
            choices={[
              { level: 'ask', label: 'Ask me first' },
              { level: 'known', label: 'Alone for people I know' },
              { level: 'never', label: 'Never' },
            ]}
          />
        </ControlRow>
        <ControlRow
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
        </ControlRow>
        <ControlRow
          label="Posting on GitHub"
          hint="Reviews and comments on pull requests, tied to the commit it tested. Never an approval or a merge."
        >
          <AuthoritySetting
            kind="github_review"
            choices={[
              { level: 'ask', label: 'Ask me first' },
              { level: 'alone', label: 'Post alone' },
              { level: 'never', label: 'Never' },
            ]}
          />
        </ControlRow>
      </Group>
    </div>
  );
}

function AccountPage() {
  const user = useUser();
  const params = useSearchParams();
  const added = params.get('added');
  const methods = useQuery({
    queryKey: [user.id, 'sign-in-methods'],
    queryFn: async () => {
      const response = await fetch('/api/v1/me/sign-in-methods');
      return ((await response.json()) as { methods: SignInMethod[] }).methods;
    },
  });
  return (
    <div className="space-y-4">
      <Group>
        <ControlRow label="Your name" hint="What Hikiuke calls you on calls and in greetings.">
          <NameSetting />
        </ControlRow>
      </Group>
      <Group>
        <ControlRow label="Sign-in methods" hint="Ways into this account. Keep at least one.">
          {methods.data ? (
            <SignInMethodsSetting
              methods={methods.data}
              justAdded={isSignInProvider(added) ? added : null}
              onChanged={() => void methods.refetch()}
            />
          ) : (
            <Skeleton className="h-16 rounded-xl" />
          )}
        </ControlRow>
        <ControlRow label="Sessions" hint="Sign out on every device, including phones.">
          <SessionsSetting />
        </ControlRow>
      </Group>
      <Group>
        <DeleteAccount />
      </Group>
    </div>
  );
}

function DataPage() {
  return (
    <div className="space-y-4">
      <Group className="px-3.5 py-3 text-[14px] leading-relaxed">
        <p>
          Every job keeps an append-only trail of what the agent saw, decided, called and got back.
          Open any thread, then{' '}
          <span className="font-semibold">About › Export the redacted trace</span> to download it
          with links and tokens removed.
        </p>
      </Group>
      <Group className="px-3.5 py-3 text-[14px] leading-relaxed">
        <p className="font-medium">Trap Pack results</p>
        <p className="mt-1 text-muted-foreground">
          How Hikiuke handled the 20 hostile test inputs, with a trace for each.
        </p>
        <a
          href="https://github.com/Blockchain-Oracle/hikiuke/blob/main/tests/trap-pack/RESULTS.md"
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-block font-semibold text-[var(--accent-color)] hover:underline"
        >
          Read the results
        </a>
      </Group>
    </div>
  );
}

function Page({ page }: { page: SettingsPage }) {
  switch (page) {
    case 'root':
      return <RootPage />;
    case 'appearance':
      return <AppearancePage />;
    case 'notifications':
      return <NotificationsPage />;
    case 'calls':
      return <CallsPage />;
    case 'connections':
      return (
        <div className="space-y-5">
          <Suspense>
            <ConnectionsView />
          </Suspense>
          <AppCatalogue />
        </div>
      );
    case 'apps':
      return <AppCatalogue autoFocus />;
    case 'routines':
      return <RoutinesView />;
    case 'authority':
      return <AuthorityPage />;
    case 'recipients':
      return (
        <Group className="p-3">
          <RecipientsSetting />
        </Group>
      );
    case 'account':
      return (
        <Suspense>
          <AccountPage />
        </Suspense>
      );
    case 'data':
      return <DataPage />;
  }
}

function Frame({
  title,
  onBack,
  children,
}: {
  title: string;
  onBack: () => void;
  children: ReactNode;
}) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-2 px-3 pt-3 pb-2">
        <button
          type="button"
          onClick={onBack}
          className="flex size-10 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
          aria-label="Back"
        >
          <ArrowLeft className="size-5" />
        </button>
        <h2 className="text-[19px] font-semibold">{title}</h2>
      </div>
      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-3 pt-1 pb-6">{children}</div>
    </div>
  );
}

/** Settings in the left column, a stack of pages that slide in (messenger.md §13). */
export function SettingsStack() {
  const { stack, back } = useSettingsStack();
  return (
    <div className="relative h-full overflow-hidden">
      {stack.map((page, depth) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: a page's place in the stack is its identity
          key={`${page}-${depth}`}
          className="absolute inset-0 animate-in bg-panel duration-300 slide-in-from-right"
          style={{ zIndex: depth }}
        >
          <Frame title={TITLES[page]} onBack={back}>
            <Page page={page} />
          </Frame>
        </div>
      ))}
    </div>
  );
}
