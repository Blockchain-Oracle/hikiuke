import { cn } from 'cn';
import {
  BookOpen,
  Globe,
  ListChecks,
  type LucideIcon,
  Mic,
  Phone,
  Plane,
  Repeat,
  Search,
  ShoppingBag,
} from 'lucide-react';
import Image from 'next/image';

/** Providers whose real logo stands for the thread (messenger.md §4: real logos, never icons). */
const LOGOS: Record<string, { light: string; dark?: string }> = {
  gmail: { light: '/logos/gmail.svg' },
  calendar: { light: '/logos/googlecalendar.svg' },
  drive: { light: '/logos/googledrive.svg' },
  slack: { light: '/logos/slack.svg' },
  github: { light: '/logos/github-light.svg', dark: '/logos/github-dark.svg' },
};

/** Work with no provider gets a glyph on its own tint, like Telegram's coloured initials. */
const GLYPHS: Record<string, { icon: LucideIcon; tint: string }> = {
  browser: { icon: Globe, tint: 'from-sky-400 to-blue-600' },
  search: { icon: Search, tint: 'from-teal-400 to-emerald-600' },
  research: { icon: BookOpen, tint: 'from-indigo-400 to-violet-600' },
  call: { icon: Phone, tint: 'from-green-400 to-emerald-600' },
  voice: { icon: Mic, tint: 'from-fuchsia-400 to-pink-600' },
  travel: { icon: Plane, tint: 'from-cyan-400 to-sky-600' },
  shopping: { icon: ShoppingBag, tint: 'from-orange-300 to-rose-500' },
  job: { icon: ListChecks, tint: 'from-slate-400 to-slate-600' },
};

const SIZES = {
  sm: { box: 'size-8', icon: 'size-4', logo: 18 },
  md: { box: 'size-12', icon: 'size-5.5', logo: 24 },
  lg: { box: 'size-24', icon: 'size-10', logo: 48 },
} as const;

export function ThreadAvatar({
  avatar,
  channel = false,
  size = 'md',
  className,
}: {
  avatar: string;
  /** A routine's channel wears a ring and a repeat badge. */
  channel?: boolean;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const s = SIZES[size];
  const logo = LOGOS[avatar];
  const glyph = GLYPHS[avatar];

  let face: React.ReactNode;
  if (avatar === 'hikiuke') {
    face = (
      <div
        className={cn(
          'flex items-center justify-center rounded-full bg-[radial-gradient(circle_at_30%_25%,color-mix(in_oklab,var(--accent-color)_55%,white),var(--accent-color))] text-white',
          s.box,
        )}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className={s.icon} fill="none">
          <path
            d="M6 8.5V16.5a1.5 1.5 0 0 0 1.5 1.5h9a1.5 1.5 0 0 0 1.5-1.5V8.5"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <rect x="9.6" y="4.6" width="4.8" height="4.8" rx="1.4" fill="currentColor" />
        </svg>
      </div>
    );
  } else if (logo) {
    face = (
      <div
        className={cn(
          'flex items-center justify-center rounded-full bg-white ring-1 ring-black/5 dark:bg-[#2b2b30] dark:ring-white/5',
          s.box,
        )}
      >
        <Image
          src={logo.light}
          alt=""
          width={s.logo}
          height={s.logo}
          className={logo.dark ? 'dark:hidden' : undefined}
        />
        {logo.dark && (
          <Image
            src={logo.dark}
            alt=""
            width={s.logo}
            height={s.logo}
            className="hidden dark:block"
          />
        )}
      </div>
    );
  } else {
    const g = glyph ?? GLYPHS.job;
    const Icon = g?.icon ?? ListChecks;
    face = (
      <div
        className={cn(
          'flex items-center justify-center rounded-full bg-gradient-to-br text-white',
          g?.tint,
          s.box,
        )}
      >
        <Icon className={s.icon} strokeWidth={2} />
      </div>
    );
  }

  return (
    <div className={cn('relative shrink-0', className)}>
      <div className={cn(channel && 'rounded-full p-[2px] ring-2 ring-[var(--accent-color)]/60')}>
        {face}
      </div>
      {channel && (
        <span className="absolute -right-0.5 -bottom-0.5 flex size-4.5 items-center justify-center rounded-full bg-[var(--accent-color)] text-white ring-2 ring-panel">
          <Repeat className="size-2.5" strokeWidth={3} />
        </span>
      )}
    </div>
  );
}
