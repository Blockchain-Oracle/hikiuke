'use client';

import { type Appearance, sanitizeAppearance } from '@hikiuke/core/appearance';
import { useTheme } from 'next-themes';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { api } from '@/lib/web-api';
import { APPEARANCE_STORAGE_KEY, PAINT_DATA } from './data';
import { paintAppearance } from './paint';

/** How long to wait after the last change before saving, so a dragged slider saves once. */
const SAVE_DELAY_MS = 400;

interface AppearanceContextValue {
  appearance: Appearance;
  update: (change: Partial<Appearance>) => void;
}

const AppearanceContext = createContext<AppearanceContextValue | null>(null);

/**
 * The owner's appearance (messenger.md §12): painted live, kept on this device for the next first
 * paint, and saved to the account so every device matches. The account's copy wins on load.
 */
export function AppearanceProvider({
  initial,
  children,
}: {
  initial: Appearance;
  children: ReactNode;
}) {
  const [appearance, setAppearance] = useState(initial);
  const { resolvedTheme, setTheme } = useTheme();
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep next-themes (the dark class) in step with the saved mode.
  useEffect(() => {
    setTheme(appearance.mode);
  }, [appearance.mode, setTheme]);

  useEffect(() => {
    paintAppearance(appearance, resolvedTheme === 'dark', PAINT_DATA);
    try {
      localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(appearance));
    } catch {}
  }, [appearance, resolvedTheme]);

  const update = useCallback((change: Partial<Appearance>) => {
    setAppearance((current) => {
      const next = sanitizeAppearance({ ...current, ...change });
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => void api.setAppearance(next), SAVE_DELAY_MS);
      return next;
    });
  }, []);

  const value = useMemo(() => ({ appearance, update }), [appearance, update]);
  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

export function useAppearance(): AppearanceContextValue {
  const value = useContext(AppearanceContext);
  if (!value) throw new Error('useAppearance must be used inside AppearanceProvider');
  return value;
}
