'use client';

import { cn } from 'cn';
import { Play, Square } from 'lucide-react';
import { useState } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useStopControls } from '@/hooks/use-stop-controls';
import { useSummary } from '@/hooks/use-summary';

/**
 * Stop everything, always one tap away at the top of the list. It pulses red while anything
 * runs; once everything is stopped the same place offers Resume.
 */
export function StopButton() {
  const { data } = useSummary();
  const { stop, resume } = useStopControls();
  const [open, setOpen] = useState(false);
  const running = (data?.running ?? 0) > 0;

  if (data?.stopped) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={() => resume.mutate()}
            disabled={resume.isPending}
            className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-done/12 px-3 text-[13px] font-semibold text-done transition-colors hover:bg-done/20"
          >
            <Play className="size-3.5 fill-current" />
            Resume
          </button>
        </TooltipTrigger>
        <TooltipContent>Everything is stopped. Resume lets your agent work again.</TooltipContent>
      </Tooltip>
    );
  }

  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className={cn(
              'relative flex size-10 shrink-0 items-center justify-center rounded-full transition-colors',
              running
                ? 'bg-failed/12 text-failed hover:bg-failed/20'
                : 'text-muted-foreground hover:bg-failed/10 hover:text-failed',
            )}
            aria-label="Stop everything"
            data-tour="stop"
          >
            {running && (
              <span className="absolute inset-0 animate-ping rounded-full bg-failed/20 [animation-duration:2s]" />
            )}
            <Square className="relative size-4 fill-current" />
          </button>
        </TooltipTrigger>
        <TooltipContent>
          {running ? `Stop everything (${data?.running} working)` : 'Stop everything'}
        </TooltipContent>
      </Tooltip>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Stop everything?</AlertDialogTitle>
            <AlertDialogDescription>
              I'll stop every job right now, cancel anything waiting, close any browser I have open
              and pause your routines. Nothing already done gets undone. You can resume any time.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep working</AlertDialogCancel>
            <AlertDialogAction variant="danger" onClick={() => stop.mutate()}>
              Stop everything
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
