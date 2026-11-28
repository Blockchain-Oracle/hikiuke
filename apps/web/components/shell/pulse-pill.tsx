'use client';

import { cn } from 'cn';
import Link from 'next/link';
import { useSummary } from '@/hooks/use-summary';

/** The header's live status: what's running and what needs you. Its dot is the app's only motion. */
export function PulsePill() {
  const { data } = useSummary();
  if (!data) return <span className="h-7 w-32 animate-pulse rounded-full bg-secondary" />;

  if (data.stopped) {
    return (
      <span className="inline-flex h-7 items-center gap-2 rounded-full border border-failed/30 bg-failed/10 px-3 text-[13px] text-failed">
        <span className="size-1.5 rounded-full bg-failed" />
        Stopped
      </span>
    );
  }

  const parts: string[] = [];
  if (data.running > 0) parts.push(`${data.running} running`);
  if (data.needsYou > 0) parts.push(`${data.needsYou} needs you`);
  const label = parts.length > 0 ? parts.join(' · ') : 'Nothing running';
  const href = data.needsYou > 0 ? '/needs-you' : '/activity';

  return (
    <Link
      href={href}
      className="inline-flex h-7 items-center gap-2 rounded-full border border-border bg-card px-3 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
    >
      <span className="relative flex size-1.5">
        {data.running > 0 && (
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-running opacity-60" />
        )}
        <span
          className={cn(
            'relative inline-flex size-1.5 rounded-full',
            data.needsYou > 0 ? 'bg-needs-you' : data.running > 0 ? 'bg-running' : 'bg-text-4',
          )}
        />
      </span>
      {label}
    </Link>
  );
}
