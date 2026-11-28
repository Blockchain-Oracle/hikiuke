import type { ReactNode } from 'react';

/** One header pattern for every place: what this page is for, in a line, and its one primary action. */
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 pb-6">
      <div className="space-y-1">
        <h1 className="text-xl tracking-tight">{title}</h1>
        {description && <p className="text-[13px] text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function PageBody({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className={`mx-auto w-full px-4 py-8 md:px-8 ${wide ? 'max-w-5xl' : 'max-w-3xl'}`}>
      {children}
    </div>
  );
}
