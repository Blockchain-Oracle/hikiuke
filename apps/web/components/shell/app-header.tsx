'use client';

import { Search } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { CommandMenu } from './command-menu';
import { NotificationCenter } from './notification-center';
import { PulsePill } from './pulse-pill';
import { StopEverything } from './stop-everything';

/** Every page's header: where you are, what's running, what needs you, and Stop everything. */
export function AppHeader() {
  const [commandOpen, setCommandOpen] = useState(false);
  const [stopOpen, setStopOpen] = useState(false);

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-border bg-background/85 px-3 backdrop-blur md:px-5">
      <SidebarTrigger className="-ml-1" />
      <div className="flex flex-1 items-center gap-2">
        <PulsePill />
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="hidden gap-2 rounded-full text-muted-foreground md:inline-flex"
        onClick={() => setCommandOpen(true)}
      >
        <Search data-icon="inline-start" />
        Search
        <kbd className="rounded border border-border bg-muted px-1.5 font-mono text-[11px]">⌘K</kbd>
      </Button>
      <NotificationCenter />
      <StopEverything open={stopOpen} onOpenChange={setStopOpen} />
      <CommandMenu
        open={commandOpen}
        onOpenChange={setCommandOpen}
        onStopEverything={() => setStopOpen(true)}
      />
    </header>
  );
}
