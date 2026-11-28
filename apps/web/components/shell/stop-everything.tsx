'use client';

import { CircleStop, Play } from 'lucide-react';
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
import { Button } from '@/components/ui/button';
import { useStopControls } from '@/hooks/use-stop-controls';
import { useSummary } from '@/hooks/use-summary';

/**
 * Always in the header. One confirmation, then everything stops (the kill switch).
 * When stopped, the same place offers Resume.
 */
export function StopEverything({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { data } = useSummary();
  const { stop, resume } = useStopControls();

  if (data?.stopped) {
    return (
      <Button
        variant="outline"
        size="sm"
        className="rounded-full"
        disabled={resume.isPending}
        onClick={() => resume.mutate()}
      >
        <Play data-icon="inline-start" />
        {resume.isPending ? 'Resuming…' : 'Resume'}
      </Button>
    );
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="rounded-full border-failed/40 text-failed hover:bg-failed/10 hover:text-failed"
        onClick={() => onOpenChange(true)}
      >
        <CircleStop data-icon="inline-start" />
        <span className="hidden sm:inline">Stop everything</span>
        <span className="sm:hidden">Stop</span>
      </Button>
      <AlertDialog open={open} onOpenChange={onOpenChange}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Stop everything?</AlertDialogTitle>
            <AlertDialogDescription>
              I'll stop every run right now, cancel anything in progress, close any browser I have
              open and pause your routines. Nothing already done gets undone. You can resume any
              time.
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
