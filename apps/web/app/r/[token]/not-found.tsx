import { ReplayHeader } from './replay-header';

/** An unknown, expired or turned-off replay link. */
export default function ReplayGone() {
  return (
    <div className="min-h-svh">
      <ReplayHeader />
      <main className="mx-auto max-w-3xl px-5 pt-24 text-center">
        <h1 className="text-[28px] tracking-tight">This replay link has stopped working</h1>
        <p className="mt-3 text-[15px] text-muted-foreground">
          It expired, or its owner turned it off. Ask them for a new one.
        </p>
      </main>
    </div>
  );
}
