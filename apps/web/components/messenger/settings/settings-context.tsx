'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

/** Every page of the settings stack (messenger.md §13). */
export const SETTINGS_PAGES = [
  'root',
  'appearance',
  'notifications',
  'calls',
  'connections',
  'apps',
  'routines',
  'authority',
  'recipients',
  'account',
  'data',
] as const;
export type SettingsPage = (typeof SETTINGS_PAGES)[number];

function isSettingsPage(value: string | null): value is SettingsPage {
  return SETTINGS_PAGES.includes(value as SettingsPage);
}

interface SettingsStack {
  open: boolean;
  stack: SettingsPage[];
  /** Opens settings at a page; deeper pages keep the root underneath so Back works. */
  openSettings: (page?: SettingsPage) => void;
  push: (page: SettingsPage) => void;
  back: () => void;
  close: () => void;
}

const SettingsContext = createContext<SettingsStack | null>(null);

/**
 * Settings live in the left column and stack like Telegram's: each page slides in over the last,
 * Back slides it away. `?settings=<page>` opens one directly (old links, OAuth returns, alerts).
 */
export function SettingsProvider({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<SettingsPage[]>([]);
  const params = useSearchParams();
  const pathname = usePathname();
  const requested = params.get('settings');

  useEffect(() => {
    if (!isSettingsPage(requested)) return;
    setStack(requested === 'root' ? ['root'] : ['root', requested]);
    // Drop the parameter so a reload doesn't reopen it. A plain history update, not a navigation,
    // so the page (and this stack) stays mounted.
    const rest = new URLSearchParams(params.toString());
    rest.delete('settings');
    window.history.replaceState(null, '', rest.size ? `${pathname}?${rest}` : pathname);
  }, [requested, params, pathname]);

  const openSettings = useCallback(
    (page: SettingsPage = 'root') => setStack(page === 'root' ? ['root'] : ['root', page]),
    [],
  );
  const push = useCallback((page: SettingsPage) => setStack((s) => [...s, page]), []);
  const back = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  const close = useCallback(() => setStack([]), []);

  const value = useMemo(
    () => ({ open: stack.length > 0, stack, openSettings, push, back, close }),
    [stack, openSettings, push, back, close],
  );
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettingsStack(): SettingsStack {
  const value = useContext(SettingsContext);
  if (!value) throw new Error('useSettingsStack must be used inside SettingsProvider');
  return value;
}
