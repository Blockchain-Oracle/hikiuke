'use client';

import { Bell } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useSummary } from '@/hooks/use-summary';

/** The bell: what needs you, one click from anywhere. Items appear here as runs raise them. */
export function NotificationCenter() {
  const { data } = useSummary();
  const waiting = data?.needsYou ?? 0;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          className="relative rounded-full"
          aria-label={waiting > 0 ? `${waiting} things need you` : 'Notifications'}
        >
          <Bell />
          {waiting > 0 && (
            <span className="absolute top-1 right-1 size-2 rounded-full bg-needs-you ring-2 ring-background" />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="border-b border-border px-4 py-3 text-[13px] font-medium">Needs you</div>
        {waiting === 0 ? (
          <div className="px-4 py-8 text-center text-[13px] text-muted-foreground">
            Nothing needs you right now.
            <br />
            When I need a decision, it shows up here.
          </div>
        ) : (
          <div className="px-4 py-4 text-[13px]">
            <Link href="/needs-you" className="text-foreground underline underline-offset-4">
              {waiting === 1
                ? '1 thing is waiting for you'
                : `${waiting} things are waiting for you`}
            </Link>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
