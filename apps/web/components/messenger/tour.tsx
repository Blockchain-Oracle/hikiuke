'use client';

import { cn } from 'cn';
import { X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useState } from 'react';

/**
 * The first-run tour (Abu: "they have to press next, optional or skip"): four stops over the
 * places that matter, shown once per device. Each stop points at a real element by its
 * `data-tour` name; a stop whose element isn't on screen (a phone, a closed panel) is skipped.
 */

const SEEN_KEY = 'hikiuke.tour.v1';
const GAP_PX = 12;
const CARD_WIDTH = 300;
const START_DELAY_MS = 900;

const STOPS = [
  {
    target: 'composer',
    title: 'Hand it a job',
    body: 'Say it in a sentence. Hikiuke opens a thread for it and gets on with it while you do something else. The mic starts a voice call.',
  },
  {
    target: 'list',
    title: 'Every job is a thread',
    body: 'Working shows dots, Needs you shows an amber count, done shows two ticks. Right-click a thread to pin, mute or archive it.',
  },
  {
    target: 'rail',
    title: 'Whatever needs you waits here',
    body: 'Approve or decline right from the rail, see what is running and your day at a glance.',
  },
  {
    target: 'stop',
    title: 'Stop everything, one tap',
    body: 'Stops every job, closes every browser and pauses every routine. Nothing already done is undone.',
  },
] as const;

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

function boxOf(target: string): Box | null {
  const el = document.querySelector(`[data-tour="${target}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return null;
  return { top: r.top, left: r.left, width: r.width, height: r.height };
}

export function Tour() {
  const [step, setStep] = useState<number | null>(null);
  const [box, setBox] = useState<Box | null>(null);

  useEffect(() => {
    if (localStorage.getItem(SEEN_KEY)) return;
    const timer = setTimeout(() => setStep(0), START_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  const finish = useCallback(() => {
    localStorage.setItem(SEEN_KEY, new Date().toISOString());
    setStep(null);
  }, []);

  // Skip stops whose element isn't showing, and follow the element as the window changes.
  useLayoutEffect(() => {
    if (step === null) return;
    const stop = STOPS[step];
    if (!stop) {
      finish();
      return;
    }
    const found = boxOf(stop.target);
    if (!found) {
      setStep(step + 1);
      return;
    }
    setBox(found);
    const onResize = () => setBox(boxOf(stop.target));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [step, finish]);

  if (step === null || !box) return null;
  const stop = STOPS[step];
  if (!stop) return null;

  // Place the card beside the element, on whichever side has room.
  const roomRight = window.innerWidth - (box.left + box.width);
  const left =
    roomRight > CARD_WIDTH + GAP_PX * 2
      ? box.left + box.width + GAP_PX
      : Math.max(GAP_PX, Math.min(box.left, window.innerWidth - CARD_WIDTH - GAP_PX));
  const below = roomRight <= CARD_WIDTH + GAP_PX * 2;
  const top = below
    ? Math.max(GAP_PX, box.top - 190)
    : Math.min(window.innerHeight - 220, Math.max(GAP_PX, box.top));

  return (
    <div className="fixed inset-0 z-[55]" role="dialog" aria-label="A quick tour">
      <div
        className="pointer-events-none absolute rounded-[26px] ring-[3px] ring-[var(--accent-color)] transition-all duration-300"
        style={{
          top: box.top - 4,
          left: box.left - 4,
          width: box.width + 8,
          height: box.height + 8,
          boxShadow: '0 0 0 9999px rgba(0,0,0,0.45)',
        }}
      />
      <div
        className="absolute rounded-2xl bg-panel p-4 shadow-float transition-all duration-300"
        style={{ top, left, width: CARD_WIDTH }}
      >
        <div className="flex items-start justify-between gap-2">
          <p className="text-[16px] font-semibold">{stop.title}</p>
          <button
            type="button"
            onClick={finish}
            className="-mt-1 -mr-1 rounded-full p-1 text-muted-foreground hover:bg-foreground/[0.06]"
            aria-label="Skip the tour"
          >
            <X className="size-4" />
          </button>
        </div>
        <p className="mt-1.5 text-[14px] leading-relaxed text-muted-foreground">{stop.body}</p>
        <div className="mt-4 flex items-center justify-between">
          <span className="flex gap-1">
            {STOPS.map((s, i) => (
              <span
                key={s.target}
                className={cn(
                  'h-1.5 rounded-full transition-all',
                  i === step ? 'w-5 bg-[var(--accent-color)]' : 'w-1.5 bg-foreground/15',
                )}
              />
            ))}
          </span>
          <span className="flex gap-2">
            <button
              type="button"
              onClick={finish}
              className="rounded-full px-3 py-1.5 text-[13.5px] font-medium text-muted-foreground hover:text-foreground"
            >
              Skip
            </button>
            <button
              type="button"
              onClick={() => setStep(step + 1)}
              className="rounded-full bg-[var(--accent-color)] px-4 py-1.5 text-[13.5px] font-semibold text-white"
            >
              {step === STOPS.length - 1 ? 'Done' : 'Next'}
            </button>
          </span>
        </div>
      </div>
    </div>
  );
}
