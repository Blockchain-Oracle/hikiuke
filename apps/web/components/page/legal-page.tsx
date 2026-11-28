import Link from 'next/link';
import type { ReactNode } from 'react';
import { Wordmark } from '@/components/brand/mark';

export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-svh">
      <header className="mx-auto flex h-16 max-w-3xl items-center px-5">
        <Link href="/">
          <Wordmark />
        </Link>
      </header>
      <main className="mx-auto max-w-3xl px-5 pt-8 pb-24">
        <h1 className="text-[32px] tracking-tight">{title}</h1>
        <p className="mt-2 font-mono text-[12px] text-text-3">Updated {updated}</p>
        <div className="mt-10 space-y-8 text-[15px] leading-relaxed text-muted-foreground [&_h2]:mb-2 [&_h2]:text-[17px] [&_h2]:text-foreground [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1">
          {children}
        </div>
      </main>
    </div>
  );
}
