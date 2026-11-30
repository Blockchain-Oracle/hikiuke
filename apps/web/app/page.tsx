import {
  ArrowRight,
  BookOpen,
  CircleStop,
  Film,
  GitPullRequest,
  Globe,
  Inbox,
  Mail,
  Mic,
  Plug,
  ShieldCheck,
  Siren,
} from 'lucide-react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { Mark } from '@/components/brand/mark';
import { optionalSession } from '@/lib/session';

export const metadata: Metadata = {
  title: { absolute: 'Hikiuke · hand it over, walk away' },
  description:
    'A personal agent in a chat. Each job gets its own thread; it works while you are away, asks before anything that matters, and you can watch, step in or stop it.',
};

const REPO = 'https://github.com/Blockchain-Oracle/hikiuke';

const FEATURES = [
  {
    eyebrow: 'Threads',
    title: 'Every job gets its own thread.',
    body: 'Hand it over in a sentence. Hikiuke says what it understood, opens a thread and gets on with it. Follow up in the same thread, and it remembers what happened so far.',
    shot: '/landing/job-2.jpg',
    alt: 'A research job in its own thread, with the steps folded into one line and a cited answer',
  },
  {
    eyebrow: 'Watch and replay',
    title: 'Watch it browse. Replay it later.',
    body: 'Errands run in a real hosted browser you can watch live and take over. Every browser job leaves a recording you can play, scrub and download.',
    shot: '/landing/job-1.jpg',
    alt: 'A browser job comparing pricing pages, with its recording',
  },
  {
    eyebrow: 'Read-back Receipt',
    title: 'Nothing leaves without your OK.',
    body: 'Before it sends, submits, books or changes anything, you get a Receipt with the exact values. Approve, edit or decline from any device. Enforced on the server, not promised in a prompt.',
    shot: '/landing/job-3.jpg',
    alt: 'A Receipt showing the exact form values before the agent submits',
  },
  {
    eyebrow: 'Make it yours',
    title: 'Your colours, your wallpaper.',
    body: 'Themes, accents and doodle wallpapers, light and dark, saved to your account so every device looks the same.',
    shot: '/landing/appearance.jpg',
    alt: 'Settings › Appearance with theme cards and a wallpaper grid',
  },
] as const;

const JOBS = [
  {
    icon: Mail,
    title: 'Inbox and calendar',
    body: 'Replies in the right thread, finds a time, files the noise. Never bothers you with codes or your own sign-ins.',
  },
  {
    icon: BookOpen,
    title: 'Research',
    body: 'Searches and reads with Keenable, answers with sources you can open.',
  },
  {
    icon: Globe,
    title: 'Errands on the web',
    body: 'Fills forms and carts in a Solari browser, and stops at the button that matters.',
  },
  {
    icon: GitPullRequest,
    title: 'Code',
    body: 'Reviews pull requests with the tests run in a sandbox and a Graphify impact map; diagnoses failed builds.',
  },
  {
    icon: Plug,
    title: 'Any app',
    body: 'Notion, Linear, HubSpot, Outlook and hundreds more through Composio. Reads freely, asks before every change.',
  },
  {
    icon: Mic,
    title: 'Talk to it',
    body: 'Call your agent, hand over a job by voice and hang up. It carries on.',
  },
] as const;

const SAFETY = [
  {
    icon: ShieldCheck,
    title: 'Asks before it acts',
    body: 'Sends, submits, payments and changes in your apps wait for you. A rule can never approve its own proposal.',
  },
  {
    icon: CircleStop,
    title: 'Stop everything',
    body: 'One tap stops every job, closes every browser and pauses every routine, and says what it stopped.',
  },
  {
    icon: Siren,
    title: 'Content is data',
    body: 'An email or page that tries to give it orders gets flagged, not obeyed. Run against the Agentware Trap Pack, with every result published.',
  },
  {
    icon: Film,
    title: 'Every step recorded',
    body: 'What it saw, decided, called and got back, with a redacted trace you can export.',
  },
  {
    icon: Inbox,
    title: 'Quiet by default',
    body: 'Mail is sorted before anything runs. Only what needs you becomes a thread.',
  },
] as const;

const BUILT_ON = [
  'Solari browsers and sandboxes',
  'Keenable search',
  'Composio connections',
  'Claude by Anthropic',
  'Graphify impact maps',
  'ElevenLabs voice',
] as const;

function TryButton() {
  return (
    <Link
      href="/try"
      className="inline-flex h-12 items-center gap-2 rounded-full bg-[var(--accent-color)] px-6 text-[15px] font-semibold text-white shadow-float transition-transform hover:scale-[1.02]"
    >
      Try it now
      <span className="font-normal opacity-80">· free, no sign-up</span>
      <ArrowRight className="size-4" />
    </Link>
  );
}

function Shot({ src, alt, priority }: { src: string; alt: string; priority?: boolean }) {
  return (
    <div className="overflow-hidden rounded-[22px] bg-panel p-1.5 shadow-float ring-1 ring-black/5 dark:ring-white/5">
      <Image
        src={src}
        alt={alt}
        width={2880}
        height={1800}
        priority={priority}
        className="h-auto w-full rounded-[16px]"
        sizes="(min-width: 1024px) 60vw, 100vw"
      />
    </div>
  );
}

function Section({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <section id={id} className="mx-auto max-w-6xl px-5 py-20 md:py-28">
      {children}
    </section>
  );
}

const NAV_LINK =
  'hidden rounded-full px-3 py-1.5 text-[14px] text-muted-foreground hover:text-foreground md:inline';

export default async function LandingPage() {
  if (await optionalSession()) redirect('/home');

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
            <Link href="/demo" className={NAV_LINK}>
              Demo
            </Link>
            <a href="#how" className={NAV_LINK}>
              How it works
            </a>
            <a href="#safety" className={NAV_LINK}>
              Safety
            </a>
            <a href={REPO} className={NAV_LINK}>
              GitHub
            </a>
            <span className="flex-1" />
            <Link
              href="/sign-in"
              className="rounded-full px-3.5 py-2 text-[14px] font-medium hover:bg-foreground/[0.06]"
            >
              Open the app
            </Link>
            <Link
              href="/try"
              className="rounded-full bg-[var(--accent-color)] px-4 py-2 text-[14px] font-semibold text-white"
            >
              Try it now
            </Link>
          </nav>
        </header>

        <main>
          <section className="relative mx-auto max-w-6xl px-5 pt-20 pb-12 text-center md:pt-28">
            {/* A soft pool of the page colour behind the words, so they read over the doodles. */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-10 -z-10 mx-auto h-[520px] max-w-4xl rounded-full bg-[radial-gradient(ellipse_at_center,var(--background)_35%,transparent_72%)] opacity-90"
            />
            <p className="mx-auto inline-flex items-center gap-2 rounded-full bg-panel/80 px-3.5 py-1.5 text-[13px] text-muted-foreground shadow-bubble backdrop-blur">
              <span className="size-2 rounded-full bg-done" />
              引き受け · to take something on
            </p>
            <h1 className="mt-6 text-[48px] leading-[1.02] font-semibold tracking-[-0.035em] md:text-[76px]">
              <span className="text-muted-foreground">Hand it over.</span>
              <br />
              Walk away.
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-[18px] leading-relaxed text-muted-foreground">
              Hikiuke is a personal agent in a chat. Each job gets its own thread. It works while
              you're gone, asks before anything that matters, and you can watch, step in or stop it.
            </p>
            <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
              <TryButton />
              <Link
                href="/sign-in"
                className="inline-flex h-12 items-center rounded-full bg-panel/90 px-6 text-[15px] font-semibold shadow-bubble backdrop-blur hover:bg-panel"
              >
                Open the app
              </Link>
            </div>
          </section>
          <div className="mx-auto max-w-6xl px-5 pb-10">
            <Shot
              src="/landing/home.jpg"
              alt="Hikiuke: the thread list, your agent's thread and your day beside it"
              priority
            />
          </div>

          <Section id="how">
            <div className="space-y-24 md:space-y-32">
              {FEATURES.map((feature, index) => (
                <div
                  key={feature.title}
                  className="grid items-center gap-10 md:grid-cols-[2fr_3fr] md:gap-14"
                >
                  <div className={index % 2 === 1 ? 'md:order-2' : ''}>
                    <p className="text-[13px] font-semibold tracking-wide text-[var(--accent-color)] uppercase">
                      {feature.eyebrow}
                    </p>
                    <h2 className="mt-3 text-[34px] leading-tight font-semibold tracking-tight md:text-[40px]">
                      {feature.title}
                    </h2>
                    <p className="mt-4 text-[17px] leading-relaxed text-muted-foreground">
                      {feature.body}
                    </p>
                  </div>
                  <Shot src={feature.shot} alt={feature.alt} />
                </div>
              ))}
            </div>
          </Section>

          <Section>
            <h2 className="text-center text-[34px] font-semibold tracking-tight md:text-[44px]">
              <span className="text-muted-foreground">One agent,</span> every kind of job.
            </h2>
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {JOBS.map((job) => (
                <div key={job.title} className="rounded-[24px] bg-panel p-6 shadow-bubble">
                  <span className="flex size-11 items-center justify-center rounded-2xl bg-[var(--accent-color)]/14 text-[var(--accent-color)]">
                    <job.icon className="size-5.5" />
                  </span>
                  <p className="mt-4 text-[18px] font-semibold">{job.title}</p>
                  <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">
                    {job.body}
                  </p>
                </div>
              ))}
            </div>
          </Section>

          <Section id="safety">
            <div className="rounded-[32px] bg-panel p-8 shadow-float md:p-14">
              <h2 className="text-[34px] font-semibold tracking-tight md:text-[44px]">
                <span className="text-muted-foreground">An agent you can walk away from</span> has
                to know when to stop.
              </h2>
              <div className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-5">
                {SAFETY.map((item) => (
                  <div key={item.title}>
                    <item.icon className="size-6 text-[var(--accent-color)]" />
                    <p className="mt-3 text-[16px] font-semibold">{item.title}</p>
                    <p className="mt-1.5 text-[14px] leading-relaxed text-muted-foreground">
                      {item.body}
                    </p>
                  </div>
                ))}
              </div>
              <a
                href={`${REPO}/blob/main/tests/trap-pack/RESULTS.md`}
                className="mt-10 inline-flex items-center gap-1.5 text-[15px] font-semibold text-[var(--accent-color)] hover:underline"
              >
                Read the Trap Pack results
                <ArrowRight className="size-4" />
              </a>
            </div>
          </Section>

          <Section>
            <p className="text-center text-[13px] font-semibold tracking-wide text-muted-foreground uppercase">
              Built on
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {BUILT_ON.map((name) => (
                <span
                  key={name}
                  className="rounded-full bg-panel px-4 py-2 text-[14.5px] font-medium shadow-bubble"
                >
                  {name}
                </span>
              ))}
            </div>
            <div className="mt-20 text-center">
              <h2 className="text-[40px] font-semibold tracking-tight md:text-[56px]">
                Give it something to do.
              </h2>
              <div className="mt-8 flex justify-center">
                <TryButton />
              </div>
            </div>
          </Section>
        </main>

        <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-10 text-[14px] text-muted-foreground">
          <span>Hikiuke · MIT licensed</span>
          <nav className="flex gap-5">
            <Link href="/privacy" className="hover:text-foreground">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-foreground">
              Terms
            </Link>
            <a href={REPO} className="hover:text-foreground">
              GitHub
            </a>
          </nav>
        </footer>
      </div>
    </div>
  );
}
