'use client';

import { Button } from '@/components/ui/button';
import { useStopControls } from '@/hooks/use-stop-controls';
import { useSummary } from '@/hooks/use-summary';

/** While everything is stopped, every page says so, with the one fix (rule 12: you know where you are). */
export function StoppedBanner() {
  const { data } = useSummary();
  const { resume } = useStopControls();
  if (!data?.stopped) return null;

  return (
    <div className="flex items-center justify-between gap-3 border-b border-failed/25 bg-failed/8 px-4 py-2 text-[13px] text-failed md:px-6">
      <span>Everything is stopped. Routines are paused and nothing new will start.</span>
      <Button
        size="xs"
        variant="outline"
        className="shrink-0 rounded-full border-failed/40 text-failed hover:bg-failed/10 hover:text-failed"
        disabled={resume.isPending}
        onClick={() => resume.mutate()}
      >
        Resume
      </Button>
    </div>
  );
}
