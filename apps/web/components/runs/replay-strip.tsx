'use client';

import type { RunEventView } from '@hikiuke/api-client/types';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { clockTime } from '@/lib/format';

export interface ReplayFrame {
  readonly seq: number;
  readonly key: string;
  readonly text: string;
  readonly url: string;
  readonly at: string;
}

export function replayFrames(events: RunEventView[]): ReplayFrame[] {
  return events
    .filter((e) => e.kind === 'session' && typeof e.payload.frame === 'string')
    .map((e) => ({
      seq: e.seq,
      key: e.payload.frame as string,
      text: e.payload.text ?? '',
      url: String(e.payload.url ?? ''),
      at: e.createdAt,
    }));
}

/**
 * Replay: every browser step as a picture with what the agent did, scrubbable after the run (or
 * while it runs). Frames are served only to the run's owner.
 */
export function ReplayStrip({ runId, frames }: { runId: string; frames: ReplayFrame[] }) {
  const [index, setIndex] = useState(frames.length - 1);
  const current = frames[Math.min(Math.max(index, 0), frames.length - 1)];
  if (!current) return null;
  const src = (key: string) => `/api/v1/runs/${runId}/frames?key=${encodeURIComponent(key)}`;

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <span className="min-w-0 flex-1 truncate text-[13px]">
          <span className="font-mono text-[12px] text-text-3">
            {Math.min(index, frames.length - 1) + 1}/{frames.length} · {clockTime(current.at)}
          </span>{' '}
          {current.text}
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Previous step"
          disabled={index <= 0}
          onClick={() => setIndex(index - 1)}
        >
          <ChevronLeft />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Next step"
          disabled={index >= frames.length - 1}
          onClick={() => setIndex(index + 1)}
        >
          <ChevronRight />
        </Button>
      </div>
      {/* biome-ignore lint/performance/noImgElement: private frames from an authenticated route. */}
      <img
        src={src(current.key)}
        alt={current.text}
        className="block aspect-[16/10] w-full bg-secondary/40 object-contain"
      />
      <p className="truncate border-t border-border px-3 py-1.5 font-mono text-[11px] text-text-3">
        {current.url}
      </p>
      <div className="flex gap-1.5 overflow-x-auto border-t border-border p-2">
        {frames.map((f, i) => (
          <button
            key={f.seq}
            type="button"
            aria-label={`Step ${i + 1}: ${f.text}`}
            onClick={() => setIndex(i)}
            className={`shrink-0 overflow-hidden rounded-md border ${i === index ? 'border-foreground' : 'border-border opacity-70 hover:opacity-100'}`}
          >
            {/* biome-ignore lint/performance/noImgElement: private frames from an authenticated route. */}
            <img
              src={src(f.key)}
              alt=""
              className="block h-12 w-[77px] object-cover"
              loading="lazy"
            />
          </button>
        ))}
      </div>
    </div>
  );
}
