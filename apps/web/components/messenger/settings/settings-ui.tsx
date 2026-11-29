import { cn } from 'cn';
import { ChevronRight, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** A rounded group of rows, like Telegram's settings cards. */
export function Group({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('overflow-hidden rounded-2xl bg-panel-raised', className)}>{children}</div>
  );
}

export function GroupLabel({ children }: { children: ReactNode }) {
  return <p className="mb-1.5 px-3 text-[13px] font-medium text-muted-foreground">{children}</p>;
}

/** One row: a coloured square icon, a title, a line under it, and a chevron. */
export function SettingsRow({
  icon: Icon,
  colour,
  title,
  hint,
  value,
  onClick,
  danger,
}: {
  icon: LucideIcon;
  colour: string;
  title: string;
  hint?: string;
  value?: ReactNode;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3.5 px-3 py-2.5 text-left transition-colors hover:bg-foreground/[0.04]"
    >
      <span
        className={cn(
          'flex size-8 shrink-0 items-center justify-center rounded-[9px] text-white',
          colour,
        )}
      >
        <Icon className="size-4.5" strokeWidth={2.2} />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn('block text-[15px] font-medium', danger && 'text-failed')}>
          {title}
        </span>
        {hint && <span className="block truncate text-[13px] text-muted-foreground">{hint}</span>}
      </span>
      {value}
      <ChevronRight className="size-4 shrink-0 text-text-4" />
    </button>
  );
}

/** A labelled control row inside a settings page. */
export function ControlRow({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2.5 border-b border-border px-3.5 py-3 last:border-0">
      <div>
        <p className="text-[15px] font-medium">{label}</p>
        {hint && <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{hint}</p>}
      </div>
      <div>{children}</div>
    </div>
  );
}
