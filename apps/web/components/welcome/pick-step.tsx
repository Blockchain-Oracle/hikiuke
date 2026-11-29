'use client';

import { cn } from 'cn';
import { Check } from 'lucide-react';
import { PICKS, type PickId } from './welcome-picks';

/** "What should I look after?": pick any; each card says what the job does and what asks first. */
export function PickStep({
  picks,
  onToggle,
}: {
  picks: readonly PickId[];
  onToggle: (id: PickId) => void;
}) {
  return (
    <div className="grid gap-2.5">
      {PICKS.map((pick) => {
        const on = picks.includes(pick.id);
        return (
          <button
            key={pick.id}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(pick.id)}
            className={cn(
              'flex items-start gap-3 rounded-xl border bg-card p-4 text-left transition-colors',
              on ? 'border-foreground' : 'border-border hover:border-edge-strong',
            )}
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary">
              <pick.icon className="size-4" />
            </span>
            <span className="min-w-0 flex-1 space-y-1">
              <span className="block text-[14px] font-medium">{pick.title}</span>
              <span className="block text-[13px] leading-relaxed text-muted-foreground">
                {pick.body}
              </span>
            </span>
            <span
              aria-hidden
              className={cn(
                'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border',
                on ? 'border-foreground bg-foreground text-background' : 'border-border',
              )}
            >
              {on && <Check className="size-3" />}
            </span>
          </button>
        );
      })}
    </div>
  );
}
