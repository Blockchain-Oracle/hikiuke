'use client';

import { cn } from 'cn';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { OfflineBanner } from '@/components/shell/offline-banner';
import { StoppedBanner } from '@/components/shell/stopped-banner';
import { ListPanel } from './list/list-panel';
import { Tour } from './tour';
import { VoiceCallProvider } from './voice/voice-call';

/**
 * The messenger frame (messenger.md §3): the thread list on the left, the open thread (and its side
 * panel) beside it, all floating over the wallpaper. On a phone the list is its own screen (/chats).
 */
export function MessengerFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const listScreen = pathname === '/chats';
  return (
    <VoiceCallProvider>
      <div className="relative z-[1] flex h-dvh gap-3 md:p-3">
        <ListPanel
          className={cn(
            'w-full shrink-0 md:flex md:w-[340px] lg:w-[370px]',
            listScreen ? 'flex rounded-none md:rounded-[28px]' : 'hidden',
          )}
        />
        <Tour />
        <main className={cn('min-w-0 flex-1', listScreen ? 'hidden md:flex' : 'flex')}>
          {children}
        </main>
        <div className="pointer-events-none fixed inset-x-0 top-2 z-50 flex flex-col items-center gap-2 px-3">
          <div className="pointer-events-auto w-full max-w-xl overflow-hidden rounded-2xl shadow-float empty:hidden">
            <StoppedBanner />
            <OfflineBanner />
          </div>
        </div>
      </div>
    </VoiceCallProvider>
  );
}
