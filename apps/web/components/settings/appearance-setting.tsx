'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useSyncExternalStore } from 'react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

const subscribeNoop = () => () => {};

export function AppearanceSetting() {
  const { theme, setTheme } = useTheme();
  // The chosen theme is only known in the browser; render the default on the server.
  const mounted = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );
  return (
    <Tabs value={mounted ? (theme ?? 'system') : 'system'} onValueChange={setTheme}>
      <TabsList>
        <TabsTrigger value="light">
          <Sun /> Light
        </TabsTrigger>
        <TabsTrigger value="dark">
          <Moon /> Dark
        </TabsTrigger>
        <TabsTrigger value="system">
          <Monitor /> System
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
