import type { ReactNode } from 'react';

export function Section({
  title,
  count,
  tone = 'neutral',
  children,
}: {
  title: string;
  count?: number;
  tone?: 'neutral' | 'needs-you' | 'running';
  children: ReactNode;
}) {
  const countClass =
    tone === 'needs-you'
      ? 'bg-needs-you/12 text-needs-you'
      : tone === 'running'
        ? 'bg-running/12 text-running'
        : 'bg-secondary text-muted-foreground';
  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.08em] text-text-3">
        {title}
        {count !== undefined && count > 0 && (
          <span
            className={`rounded-full px-1.5 py-px font-sans text-[11px] normal-case ${countClass}`}
          >
            {count}
          </span>
        )}
      </h2>
      {children}
    </section>
  );
}
