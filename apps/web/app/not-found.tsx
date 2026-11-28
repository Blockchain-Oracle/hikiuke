import Link from 'next/link';
import { Mark } from '@/components/brand/mark';
import { Button } from '@/components/ui/button';

/** Also what someone sees for a run or decision that isn't theirs: nothing leaks (J17). */
export default function NotFound() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-5 px-4 text-center">
      <Mark className="size-8" />
      <div className="space-y-1.5">
        <h1 className="text-[22px] tracking-tight">Not found</h1>
        <p className="text-[14px] text-muted-foreground">
          This page doesn't exist, or it belongs to another account.
        </p>
      </div>
      <Button asChild variant="outline" className="rounded-full">
        <Link href="/home">Go home</Link>
      </Button>
    </main>
  );
}
