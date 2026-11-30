import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { Wordmark } from '@/components/brand/mark';

/** The top of a public replay: who made it, and a way in for whoever's watching. */
export function ReplayHeader() {
  return (
    <header className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
      <Link href="/">
        <Wordmark />
      </Link>
      <Link
        href="/try"
        className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-color)] px-4 py-2 text-[14px] font-semibold text-white transition-transform hover:scale-[1.03]"
      >
        Try Hikiuke
        <ArrowRight className="size-4" />
      </Link>
    </header>
  );
}
