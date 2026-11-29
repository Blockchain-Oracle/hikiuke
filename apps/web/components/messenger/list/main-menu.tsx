'use client';

import { LogOut, Menu, Moon, Plug, Repeat, Settings, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import { useUser } from '@/components/shell/user-context';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Switch } from '@/components/ui/switch';
import { useAppearance } from '@/lib/appearance/provider';
import { authClient } from '@/lib/auth-client';
import { useSettingsStack } from '../settings/settings-context';

/** Telegram's main menu, for an agent: you, where things connect, settings, night mode, sign out. */
export function MainMenu() {
  const user = useUser();
  const router = useRouter();
  const settings = useSettingsStack();
  const { resolvedTheme } = useTheme();
  const { update } = useAppearance();
  const dark = resolvedTheme === 'dark';

  async function signOut() {
    await authClient.signOut();
    router.push('/sign-in');
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
        aria-label="Open menu"
      >
        <Menu className="size-5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="glass w-64 rounded-2xl border-border p-1.5 shadow-float"
      >
        <DropdownMenuItem
          className="gap-3 rounded-xl py-2"
          onSelect={() => settings.openSettings()}
        >
          <Avatar className="size-8">
            {user.image && <AvatarImage src={user.image} alt="" />}
            <AvatarFallback className="bg-[var(--accent-color)] text-xs text-white">
              {user.name.slice(0, 1)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="truncate text-[14px] font-semibold">{user.name}</p>
            <p className="truncate text-[12px] text-muted-foreground">{user.email}</p>
          </div>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="rounded-xl py-2"
          onSelect={() => settings.openSettings('connections')}
        >
          <Plug />
          Connections
        </DropdownMenuItem>
        <DropdownMenuItem
          className="rounded-xl py-2"
          onSelect={() => settings.openSettings('routines')}
        >
          <Repeat />
          Routines
        </DropdownMenuItem>
        <DropdownMenuItem
          className="rounded-xl py-2"
          onSelect={() => settings.openSettings('authority')}
        >
          <ShieldCheck />
          What it may do alone
        </DropdownMenuItem>
        <DropdownMenuItem className="rounded-xl py-2" onSelect={() => settings.openSettings()}>
          <Settings />
          Settings
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="rounded-xl py-2"
          onSelect={(event) => {
            event.preventDefault();
            update({ mode: dark ? 'light' : 'dark' });
          }}
        >
          <Moon />
          Night mode
          <Switch checked={dark} className="ml-auto pointer-events-none" tabIndex={-1} />
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="rounded-xl py-2" onSelect={signOut}>
          <LogOut />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
