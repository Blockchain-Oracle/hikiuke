import { cn } from 'cn';
import { BellRing, CircleDashed, type LucideIcon, Mail, Send, Sparkles } from 'lucide-react';
import type { Route } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import type { GuideCard, GuideIcon } from '@/lib/server/guide-cards';

const ICONS: Record<GuideIcon, LucideIcon> = {
  mail: Mail,
  routine: CircleDashed,
  pick: Sparkles,
  bell: BellRing,
  send: Send,
};

const LOGO_SIZE = 18;

/**
 * First-run guide (flows.md §11): only what is still left, in order. A routine that is on but
 * hasn't produced anything yet shows as waiting, so a quiet Home never looks broken.
 */
export function GettingStarted({ cards }: { cards: readonly GuideCard[] }) {
  return (
    <ol className="grid gap-3 md:grid-cols-3">
      {cards.map((card, index) => {
        const Icon = ICONS[card.icon];
        return (
          <li key={card.key}>
            <Link
              href={card.href as Route}
              className="flex h-full flex-col gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-edge-strong"
            >
              <div className="flex items-center justify-between">
                <span
                  className={cn(
                    'flex size-8 items-center justify-center rounded-lg',
                    card.waiting ? 'bg-running/12 text-running' : 'bg-secondary',
                  )}
                >
                  <Icon className="size-4" />
                </span>
                <span className="font-mono text-[11px] text-text-3">
                  {card.waiting ? 'Waiting' : `0${index + 1}`}
                </span>
              </div>
              <div className="space-y-1">
                <p className="text-[14px] font-medium">{card.title}</p>
                <p className="text-[13px] leading-relaxed text-muted-foreground">{card.body}</p>
              </div>
              {card.logos.length > 0 && (
                <div className="mt-auto flex gap-1.5">
                  {card.logos.map((logo) => (
                    <Image
                      key={logo}
                      src={`/logos/${logo}.svg`}
                      alt=""
                      width={LOGO_SIZE}
                      height={LOGO_SIZE}
                    />
                  ))}
                </div>
              )}
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
