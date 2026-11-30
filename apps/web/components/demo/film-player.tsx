'use client';

import { cn } from 'cn';
import { Play } from 'lucide-react';
import Image from 'next/image';
import { useState } from 'react';
import { clock, type DemoFilm, embedUrl } from '@/lib/demo';

/**
 * The demo film: a poster until someone presses play (nothing loads from YouTube before that),
 * then the privacy-enhanced YouTube player. The chapters beside it start the film at that moment.
 */
export function FilmPlayer({ film }: { film: DemoFilm }) {
  // null: the poster is showing. A number: the player is open, started at that second.
  const [start, setStart] = useState<number | null>(null);

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
      <div className="overflow-hidden rounded-[22px] bg-panel p-1.5 shadow-float ring-1 ring-black/5 dark:ring-white/5">
        <div className="relative aspect-video overflow-hidden rounded-[16px] bg-black">
          {start === null ? (
            <button
              type="button"
              onClick={() => setStart(0)}
              className="group absolute inset-0"
              aria-label={`Play the demo, ${film.length}`}
            >
              <Image
                src="/demo/poster-hand-it-over.jpg"
                alt="Abu beside the words Hand it over. Walk away."
                fill
                priority
                sizes="(min-width: 1024px) 70vw, 100vw"
                className="object-cover transition-transform duration-500 group-hover:scale-[1.02]"
              />
              <span className="absolute bottom-5 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-full bg-black/70 py-2 pr-5 pl-2 text-[15px] font-semibold text-white backdrop-blur">
                <span className="flex size-10 items-center justify-center rounded-full bg-[var(--accent-color)]">
                  <Play className="size-5 fill-white" />
                </span>
                Play · {film.length}
              </span>
            </button>
          ) : (
            <iframe
              // A new start remounts the player so it jumps to that chapter.
              key={start}
              src={embedUrl(film.videoId, start)}
              title="Hikiuke demo"
              className="absolute inset-0 size-full"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
            />
          )}
        </div>
      </div>

      <ol className="flex flex-col gap-1 rounded-[22px] bg-panel p-3 shadow-bubble">
        <li className="px-3 pt-2 pb-1.5 text-[13px] font-semibold tracking-wide text-muted-foreground uppercase">
          Chapters
        </li>
        {film.chapters.map((chapter) => (
          <li key={chapter.at}>
            <button
              type="button"
              onClick={() => setStart(chapter.at)}
              className={cn(
                'flex w-full items-baseline gap-3 rounded-2xl px-3 py-2.5 text-left text-[14.5px] leading-snug hover:bg-foreground/[0.05]',
                start === chapter.at && 'bg-[var(--accent-color)]/12 text-foreground',
              )}
            >
              <span className="w-9 shrink-0 font-mono text-[13px] text-[var(--accent-color)] tabular-nums">
                {clock(chapter.at)}
              </span>
              <span>{chapter.title}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
