import { cn } from 'cn';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/**
 * An empty list says what would put something here, and offers that action when it exists.
 * `compact` is the one-line form for Home, where several sections can be empty at once.
 */
export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
  compact = false,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  if (compact) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
        <Icon className="size-4 shrink-0 text-text-3" />
        <p className="min-w-0 flex-1 text-[13px] text-muted-foreground">
          <span className="font-medium text-foreground">{title}.</span> {body}
        </p>
        {action}
      </div>
    );
  }

  return (
    <div
      className={cn(
        'flex flex-col items-center rounded-xl border border-dashed border-border px-6 py-12 text-center',
      )}
    >
      <span className="mb-3 flex size-9 items-center justify-center rounded-lg border border-border bg-card">
        <Icon className="size-4 text-muted-foreground" />
      </span>
      <p className="text-[14px] font-medium">{title}</p>
      <p className="mt-1 max-w-sm text-[13px] text-muted-foreground">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
