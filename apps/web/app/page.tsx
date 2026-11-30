import { ArrowRight, CircleStop, Eye, ListChecks, ShieldCheck } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Wordmark } from '@/components/brand/mark';
import { Button } from '@/components/ui/button';
import { optionalSession } from '@/lib/session';

const STEPS = [
  {
    title: 'Connect your accounts',
    body: 'Gmail, Calendar, Drive, GitHub, Slack. Only what the job needs.',
  },
  {
    title: 'Tell it what to look after',
    body: 'Meeting requests, renewals, new papers, pull requests, errands on the web.',
  },
  {
    title: 'Walk away',
    body: 'It works in our browsers and sandboxes while every device you own is closed.',
  },
  {
    title: 'Decide from your phone',
    body: 'It asks before anything that matters, with the exact details. One tap.',
  },
] as const;

const JOBS = [
  {
    title: 'Inbox & Calendar',
    body: 'Triage, replies in the right thread, scheduling, follow-ups, a daily digest.',
    logos: ['gmail', 'googlecalendar'],
  },
  {
    title: 'Documents',
    body: 'Finds the file a request needs and files what the job produces.',
    logos: ['googledrive'],
  },
  {
    title: 'Life admin',
    body: 'Renewals compared with last year, bills checked, fares found, the weekly shop.',
    logos: [],
  },
  {
    title: 'Research',
    body: 'Watches new papers, keeps your library and writes a brief whose citations open the passage.',
    logos: [],
  },
  {
    title: 'Errands on the web',
    body: 'Opens sites, fills forms and carts in a browser you can watch and take over.',
    logos: [],
  },
  {
    title: 'Code',
    body: 'Reviews pull requests with tests run, diagnoses failed builds, takes the first on-call pass.',
    logos: ['github-light'],
  },
] as const;

const SAFETY = [
  {
    icon: ShieldCheck,
    title: 'Asks before it acts',
    body: 'Sending, paying, booking and pushing wait for you, enforced in code, never just promised.',
  },
  {
    icon: Eye,
    title: 'Watch it live',
    body: 'Every step as it happens, and the browser itself when it is on the web.',
  },
  {
    icon: CircleStop,
    title: 'Stop everything',
    body: 'One action stops every run, closes every browser and pauses every routine.',
  },
  {
    icon: ListChecks,
    title: 'Every step recorded',
    body: 'What it saw, decided, called and got back, so you can replay any run.',
  },
] as const;

const BUILT_ON = ['Solari', 'Keenable', 'Treg', 'Graphify', 'Composio', 'Anthropic'] as const;

export default async function LandingPage() {
  if (await optionalSession()) redirect('/home');

  return (
    <div className="min-h-svh">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Wordmark />
        <nav className="flex items-center gap-2">
          <Button asChild variant="ghost" size="sm" className="rounded-full">
            <Link href="/sign-in">Open the app</Link>
          </Button>
          <Button asChild size="sm" className="rounded-full px-3.5">
            <Link href="/try">Try it now</Link>
          </Button>
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-5">
        <section className="max-w-3xl pt-20 pb-24 md:pt-28">
          <p className="mb-6 font-mono text-[12px] uppercase tracking-[0.1em] text-text-3">
            引き受け · to take something on
          </p>
          <h1 className="text-[44px] leading-[1.02] tracking-[-0.03em] md:text-[64px]">
            Hand it over.
            <br />
            <span className="text-muted-foreground">Walk away.</span>
          </h1>
          <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-muted-foreground">
            Hikiuke is a personal agent that takes on your inbox, errands, research and code reviews
            while you're away. It asks your phone before anything that matters, and you can always
            watch, step in or stop it.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button asChild size="lg" className="h-11 rounded-full px-5 text-[14px]">
              <Link href="/try">
                Try it now
                <span className="font-normal opacity-75">· free, no sign-up</span>
                <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
            <Button
              asChild
              variant="ghost"
              size="lg"
              className="h-11 rounded-full px-4 text-[14px]"
            >
              <a href="#how">How it works</a>
            </Button>
          </div>
        </section>

        <section id="how" className="border-t border-border py-16">
          <h2 className="mb-8 font-mono text-[12px] uppercase tracking-[0.1em] text-text-3">
            How it works
          </h2>
          <ol className="grid gap-px overflow-hidden rounded-xl border border-border bg-border md:grid-cols-4">
            {STEPS.map((step, index) => (
              <li key={step.title} className="space-y-2 bg-card p-5">
                <span className="font-mono text-[12px] text-text-3">0{index + 1}</span>
                <p className="text-[15px] font-medium">{step.title}</p>
                <p className="text-[13px] leading-relaxed text-muted-foreground">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="border-t border-border py-16">
          <h2 className="mb-8 font-mono text-[12px] uppercase tracking-[0.1em] text-text-3">
            What it takes on
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {JOBS.map((job) => (
              <div
                key={job.title}
                className="space-y-2 rounded-xl border border-border bg-card p-5"
              >
                <div className="flex items-center justify-between">
                  <p className="text-[15px] font-medium">{job.title}</p>
                  <span className="flex gap-1.5">
                    {job.logos.map((logo) => (
                      <Image key={logo} src={`/logos/${logo}.svg`} alt="" width={16} height={16} />
                    ))}
                  </span>
                </div>
                <p className="text-[13px] leading-relaxed text-muted-foreground">{job.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-t border-border py-16">
          <h2 className="mb-2 text-[28px] tracking-tight">You stay in charge.</h2>
          <p className="mb-8 text-[15px] text-muted-foreground">
            An agent you can walk away from has to know when to stop.
          </p>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {SAFETY.map((item) => (
              <div key={item.title} className="space-y-2">
                <item.icon className="size-5" />
                <p className="text-[15px] font-medium">{item.title}</p>
                <p className="text-[13px] leading-relaxed text-muted-foreground">{item.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-t border-border py-12">
          <p className="mb-4 font-mono text-[12px] uppercase tracking-[0.1em] text-text-3">
            Built on
          </p>
          <p className="flex flex-wrap gap-x-8 gap-y-2 text-[15px] text-muted-foreground">
            {BUILT_ON.map((name) => (
              <span key={name}>{name}</span>
            ))}
          </p>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-[13px] text-muted-foreground">
          <span>Hikiuke · MIT licensed</span>
          <nav className="flex gap-5">
            <Link href="/privacy" className="hover:text-foreground">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-foreground">
              Terms
            </Link>
            <a
              href="https://github.com/Blockchain-Oracle/hikiuke"
              className="hover:text-foreground"
            >
              GitHub
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
