import { ArrowRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Mark } from '@/components/brand/mark';
import { FilmPlayer } from '@/components/demo/film-player';
import { DEMO_FILM } from '@/lib/demo';

export const metadata: Metadata = {
  title: 'Demo',
  description:
    'Watch Hikiuke review a pull request with nobody at the keyboard, hold an email for a yes, ignore a Trap Pack attack, browse, and stop on one tap.',
};

const REPO = 'https://github.com/Blockchain-Oracle/hikiuke';

/** Open to everyone, signed in or not, so a judge can watch before anything else. */
export default function DemoPage() {
  return (
    <div className="relative min-h-svh">
      <div className="wallpaper" aria-hidden="true" />
      <div className="relative z-[1]">
        <header className="sticky top-3 z-20 mx-auto mt-3 max-w-6xl px-3">
          <nav className="glass flex w-full items-center gap-1 rounded-full py-1.5 pr-1.5 pl-4 shadow-float">
            <Link href="/" className="mr-3 flex items-center gap-2 text-[16px] font-semibold">
              <Mark className="size-6" />
              Hikiuke
            </Link>
            <a
              href={REPO}
              className="hidden rounded-full px-3 py-1.5 text-[14px] text-muted-foreground hover:text-foreground md:inline"
            >
              GitHub
            </a>
            <span className="flex-1" />
            <Link
              href="/try"
              className="rounded-full bg-[var(--accent-color)] px-4 py-2 text-[14px] font-semibold text-white"
            >
              Try it now
            </Link>
          </nav>
        </header>

        <main className="relative mx-auto max-w-6xl px-5 pt-14 pb-20 md:pt-20">
          {/* A soft pool of the page colour behind the words, so they read over the doodles. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[460px] bg-[radial-gradient(ellipse_at_30%_45%,var(--background)_40%,transparent_75%)] opacity-95"
          />
          <p className="text-[13px] font-semibold tracking-wide text-[var(--accent-color)] uppercase">
            Demo · {DEMO_FILM.length}
          </p>
          <h1 className="mt-3 max-w-3xl text-[38px] leading-[1.05] font-semibold tracking-[-0.03em] md:text-[56px]">
            <span className="text-muted-foreground">One job, start to finish,</span> with nobody at
            the keyboard.
          </h1>
          <p className="mt-5 max-w-3xl text-[17px] leading-relaxed text-muted-foreground">
            A pull request opens on GitHub. Hikiuke picks it up on its own, tests the commit in a
            Solari sandbox, maps what it touches with Graphify and posts one review. Then an email
            that waits for a yes, a Trap Pack attack it ignored, a browser you can watch and replay,
            and Stop everything. Everything on screen is the live app; waits are cut.
          </p>

          <div className="mt-10">
            <FilmPlayer film={DEMO_FILM} />
          </div>

          <div className="mt-12 flex flex-wrap items-center gap-3">
            <Link
              href="/try"
              className="inline-flex h-12 items-center gap-2 rounded-full bg-[var(--accent-color)] px-6 text-[15px] font-semibold text-white shadow-float transition-transform hover:scale-[1.02]"
            >
              Try it yourself
              <span className="font-normal opacity-80">· free, no sign-up</span>
              <ArrowRight className="size-4" />
            </Link>
            <a
              href={REPO}
              className="inline-flex h-12 items-center rounded-full bg-panel/90 px-6 text-[15px] font-semibold shadow-bubble backdrop-blur hover:bg-panel"
            >
              Code, traces and docs
            </a>
            <a
              href={`${REPO}/blob/main/tests/trap-pack/RESULTS.md`}
              className="inline-flex items-center gap-1.5 px-2 text-[15px] font-semibold text-[var(--accent-color)] hover:underline"
            >
              Trap Pack results
              <ArrowRight className="size-4" />
            </a>
          </div>
        </main>
      </div>
    </div>
  );
}
