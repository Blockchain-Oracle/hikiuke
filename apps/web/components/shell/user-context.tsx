'use client';

import { createContext, type ReactNode, useContext } from 'react';

export interface ShellUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
  /** The owner's time zone, so every time reads the same on the server and in the browser. */
  timeZone: string;
  /** Set for a Try it now workspace: when it ends unless kept (messenger.md §8). */
  trialEndsAt: string | null;
  /** Sign-in providers this copy offers, for keeping a trial. */
  signInProviders: Array<'google' | 'github'>;
}

const UserContext = createContext<ShellUser | null>(null);

export function UserProvider({ user, children }: { user: ShellUser; children: ReactNode }) {
  return <UserContext.Provider value={user}>{children}</UserContext.Provider>;
}

export function useUser(): ShellUser {
  const user = useContext(UserContext);
  if (!user) throw new Error('useUser must be used inside the signed-in app shell.');
  return user;
}
