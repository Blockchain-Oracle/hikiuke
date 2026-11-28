import { cn } from 'cn';

/**
 * The Hikiuke mark: a task (the small square) handed into a held space (the open frame).
 * 引き受け means "to take something on".
 */
export function Mark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={cn('size-6 shrink-0', className)}
      fill="none"
    >
      <rect x="1" y="1" width="22" height="22" rx="6.5" className="fill-foreground" />
      <path
        d="M7 8.5V16a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V8.5"
        className="stroke-background"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <rect x="10" y="5.5" width="4" height="4" rx="1.2" className="fill-background" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span
      className={cn('flex items-center gap-2 text-[15px] font-[560] tracking-tight', className)}
    >
      <Mark />
      <span>Hikiuke</span>
    </span>
  );
}
