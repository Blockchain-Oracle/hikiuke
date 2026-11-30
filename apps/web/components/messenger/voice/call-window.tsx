'use client';

import { cn } from 'cn';
import {
  ChevronDown,
  ChevronUp,
  Mic,
  MicOff,
  PhoneOff,
  RotateCcw,
  ScreenShare,
  ScreenShareOff,
  X,
} from 'lucide-react';
import Link from 'next/link';
import {
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { ThreadAvatar } from '../thread-avatar';
import { CallJobRow, JobBrowserPeek, type JobProgress, useJobProgress } from './call-jobs';
import type { CallEngineHandle, CallEntry, CallSnapshot, CallState } from './call-types';
import type { SharedScreen } from './use-screen-share';

const STATUS: Record<CallState, string> = {
  starting: 'Calling…',
  listening: 'Listening',
  thinking: 'Working on it',
  speaking: 'Speaking',
  ended: 'Call ended',
  failed: "Couldn't connect",
  unsupported: 'Voice not available',
};

const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;
const TICK_MS = 1000;
const METER_BARS = 4;
/** How far the avatar ring grows at full agent loudness. */
const RING_GROWTH = 0.35;
const POSITION_KEY = 'hikiuke.callWindow';
const EDGE_PX = 8;

function clock(startedAt: number | null, now: number) {
  if (!startedAt) return '0:00';
  const total = Math.max(0, Math.round((now - startedAt) / MS_PER_SECOND));
  return `${Math.floor(total / SECONDS_PER_MINUTE)}:${String(total % SECONDS_PER_MINUTE).padStart(2, '0')}`;
}

function useNow(running: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, [running]);
  return now;
}

/** Drag the window by its header; the spot is remembered for the next call. */
function useDrag() {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  useLayoutEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(POSITION_KEY) ?? 'null') as {
        x: number;
        y: number;
      } | null;
      if (saved) setOffset(saved);
    } catch {}
  }, []);

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest('button, a')) return;
    if (window.matchMedia('(max-width: 639px)').matches) return;
    drag.current = { x: event.clientX, y: event.clientY, ox: offset.x, oy: offset.y };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const start = drag.current;
    const el = box.current;
    if (!start || !el) return;
    const rect = el.getBoundingClientRect();
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    // Keep the whole window on screen.
    const baseLeft = rect.left - offset.x;
    const baseTop = rect.top - offset.y;
    const x = Math.min(
      Math.max(start.ox + dx, EDGE_PX - baseLeft),
      window.innerWidth - EDGE_PX - rect.width - baseLeft,
    );
    const y = Math.min(
      Math.max(start.oy + dy, EDGE_PX - baseTop),
      window.innerHeight - EDGE_PX - rect.height - baseTop,
    );
    setOffset({ x, y });
  }

  function onPointerUp() {
    if (!drag.current) return;
    drag.current = null;
    try {
      localStorage.setItem(POSITION_KEY, JSON.stringify(offset));
    } catch {}
  }

  return { box, offset, handlers: { onPointerDown, onPointerMove, onPointerUp } };
}

export interface CallWindowProps {
  snapshot: CallSnapshot;
  muted: boolean;
  micWaiting: boolean;
  expanded: boolean;
  /** The agent thread the call was saved to; 'none' when there was nothing to keep. */
  savedTo: string | 'none' | null;
  engine: React.RefObject<CallEngineHandle | null>;
  onToggleMute: () => void;
  onHangUp: () => void;
  onToggleExpand: () => void;
  onClose: () => void;
  onRetry: () => void;
  screenShare: {
    /** The browser can share a screen and this call's agent can look at it. */
    available: boolean;
    shared: SharedScreen | null;
    onShare: () => void;
    onStop: () => void;
  };
}

/**
 * The call, as a small window over the app (Abu: "like a box, like an iMessage call"): you keep
 * using the app while you talk. Shows who's talking, what it heard, every job it opened with a
 * link, and mute / hang up. Collapsed it shows the last line; expanded, the whole conversation.
 */
export function CallWindow(props: CallWindowProps) {
  const { snapshot, muted, expanded, savedTo } = props;
  const live = !['ended', 'failed', 'unsupported'].includes(snapshot.state);
  const now = useNow(live);
  const { box, offset, handlers } = useDrag();
  const ring = useRef<HTMLSpanElement>(null);
  const bars = useRef<HTMLSpanElement>(null);
  const transcript = useRef<HTMLDivElement>(null);

  // Meters follow the real audio every frame, without re-rendering React.
  useEffect(() => {
    if (!live) return;
    let frame = 0;
    const tick = () => {
      const { input, output } = props.engine.current?.levels() ?? { input: 0, output: 0 };
      if (ring.current) ring.current.style.transform = `scale(${1 + output * RING_GROWTH})`;
      const children = bars.current?.children;
      if (children) {
        for (let i = 0; i < children.length; i += 1) {
          const bar = children[i] as HTMLElement;
          const level = muted ? 0 : Math.min(1, input * (1.6 + i * 0.5));
          bar.style.transform = `scaleY(${0.18 + level * 0.82})`;
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [live, muted, props.engine]);

  const entryCount = snapshot.entries.length;
  // biome-ignore lint/correctness/useExhaustiveDependencies: scrolls when a new entry arrives
  useEffect(() => {
    const el = transcript.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [entryCount, expanded]);

  const jobs = snapshot.entries.flatMap((e) => (e.kind === 'job' ? [e.job] : []));
  const progress = useJobProgress(jobs);
  // Watch it while you talk: the newest job that's working, if it has a browser open.
  const watching = [...jobs]
    .reverse()
    .map((job) => (job.threadId ? progress.get(job.threadId) : undefined))
    .find((p) => p?.state === 'working' && p.runId);
  const lastLine = [...snapshot.entries].reverse().find((e) => e.kind === 'line');
  const status =
    snapshot.state === 'starting' && props.micWaiting
      ? 'Allow the microphone to start'
      : `${muted && live && snapshot.state !== 'starting' ? 'Muted' : STATUS[snapshot.state]}${
          snapshot.startedAt && snapshot.state !== 'starting' && snapshot.state !== 'failed'
            ? ` · ${clock(snapshot.startedAt, now)}`
            : ''
        }`;

  return (
    <section
      ref={box}
      aria-label="Call with Hikiuke"
      style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
      className={cn(
        'glass fixed inset-x-2 top-2 z-[70] overflow-hidden rounded-[24px] text-foreground shadow-float',
        'sm:inset-x-auto sm:top-20 sm:right-5 sm:w-[340px]',
        'animate-in fade-in slide-in-from-top-2 duration-200',
      )}
    >
      <div
        {...handlers}
        className="flex cursor-grab touch-none items-center gap-3 px-3.5 pt-3.5 pb-3 select-none active:cursor-grabbing"
      >
        <div className="relative flex size-12 shrink-0 items-center justify-center">
          <span
            ref={ring}
            className={cn(
              'absolute inset-0 rounded-full bg-[var(--accent-color)]/25 transition-transform duration-75',
              snapshot.state === 'starting' && 'animate-ping [animation-duration:1.8s]',
            )}
          />
          <ThreadAvatar avatar="hikiuke" size="md" className="relative" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold">Hikiuke</p>
          <p
            className={cn(
              'truncate text-[13px]',
              muted && live ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground',
              snapshot.state === 'failed' && 'text-failed',
            )}
            aria-live="polite"
          >
            {status}
          </p>
        </div>
        {live && entryCount > 0 && (
          <button
            type="button"
            onClick={props.onToggleExpand}
            className="flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/[0.07]"
            aria-label={expanded ? 'Show less' : 'Show the whole conversation'}
            aria-expanded={expanded}
          >
            {expanded ? <ChevronUp className="size-4.5" /> : <ChevronDown className="size-4.5" />}
          </button>
        )}
        {!live && (
          <button
            type="button"
            onClick={props.onClose}
            className="flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/[0.07]"
            aria-label="Close"
          >
            <X className="size-4.5" />
          </button>
        )}
      </div>

      {live && props.screenShare.shared && (
        <div
          className="mx-3 mb-2 flex items-center gap-2 rounded-full bg-emerald-500/12 py-1.5 pr-1.5 pl-3 text-[12.5px] text-emerald-800 dark:text-emerald-300"
          role="status"
        >
          <span className="size-2 shrink-0 animate-pulse rounded-full bg-emerald-500" />
          <span className="min-w-0 flex-1 truncate">
            Hikiuke can see {props.screenShare.shared.label}
          </span>
          <button
            type="button"
            onClick={props.screenShare.onStop}
            className="shrink-0 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[12px] font-semibold text-white"
          >
            Stop
          </button>
        </div>
      )}

      {snapshot.state === 'failed' ? (
        <div className="px-4 pb-1 text-[14px] leading-snug">{snapshot.failure}</div>
      ) : expanded ? (
        <div
          ref={transcript}
          className="max-h-[300px] space-y-2.5 overflow-y-auto border-t border-border/60 px-4 py-3"
          aria-live="polite"
        >
          {snapshot.entries.map((entry, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the transcript only grows
            <Entry key={i} entry={entry} progress={progress} />
          ))}
          {snapshot.interim && (
            <p className="text-[14px] text-muted-foreground italic">{snapshot.interim}</p>
          )}
        </div>
      ) : (
        (lastLine || snapshot.interim) && (
          <div className="border-t border-border/60 px-4 py-2.5" aria-live="polite">
            {snapshot.interim ? (
              <Said who="You" text={snapshot.interim} faint />
            ) : lastLine?.kind === 'line' ? (
              <Said
                who={lastLine.line.role === 'agent' ? 'Hikiuke' : 'You'}
                text={lastLine.line.text}
                clamp
              />
            ) : null}
          </div>
        )
      )}

      {!expanded && jobs.length > 0 && (
        <ul className="space-y-1 border-t border-border/60 px-2 py-2">
          {jobs.map((job) => (
            <li key={`${job.threadId}-${job.title}`}>
              <CallJobRow
                job={job}
                progress={job.threadId ? progress.get(job.threadId) : undefined}
              />
            </li>
          ))}
        </ul>
      )}
      {live && watching?.runId && <JobBrowserPeek runId={watching.runId} />}

      <div className="flex items-center gap-2 border-t border-border/60 px-3.5 py-3">
        {live ? (
          <>
            <span
              ref={bars}
              className="flex h-5 w-8 items-center gap-[3px]"
              title={muted ? 'Muted' : 'Your microphone'}
              aria-hidden
            >
              {Array.from({ length: METER_BARS }, (_, i) => (
                <span
                  // biome-ignore lint/suspicious/noArrayIndexKey: fixed set of meter bars
                  key={i}
                  className={cn(
                    'h-full w-[4px] origin-center rounded-full transition-transform duration-75',
                    muted ? 'bg-muted-foreground/40' : 'bg-[var(--accent-color)]',
                  )}
                  style={{ transform: 'scaleY(0.18)' }}
                />
              ))}
            </span>
            <div className="flex-1" />
            {props.screenShare.available && (
              <button
                type="button"
                onClick={
                  props.screenShare.shared ? props.screenShare.onStop : props.screenShare.onShare
                }
                aria-pressed={Boolean(props.screenShare.shared)}
                aria-label={
                  props.screenShare.shared ? 'Stop sharing your screen' : 'Share your screen'
                }
                title={props.screenShare.shared ? 'Stop sharing' : 'Share your screen with Hikiuke'}
                className={cn(
                  'flex size-10 items-center justify-center rounded-full transition-colors',
                  props.screenShare.shared
                    ? 'bg-emerald-600 text-white'
                    : 'bg-foreground/[0.07] hover:bg-foreground/[0.12]',
                )}
              >
                {props.screenShare.shared ? (
                  <ScreenShareOff className="size-4.5" />
                ) : (
                  <ScreenShare className="size-4.5" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={props.onToggleMute}
              aria-pressed={muted}
              aria-label={muted ? 'Unmute' : 'Mute'}
              className={cn(
                'flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-medium transition-colors',
                muted
                  ? 'bg-foreground text-background'
                  : 'bg-foreground/[0.07] hover:bg-foreground/[0.12]',
              )}
            >
              {muted ? <MicOff className="size-4.5" /> : <Mic className="size-4.5" />}
              {muted ? 'Unmute' : 'Mute'}
            </button>
            <button
              type="button"
              onClick={props.onHangUp}
              aria-label="Hang up"
              className="flex size-10 items-center justify-center rounded-full bg-failed text-white transition-transform hover:scale-105 active:scale-95"
            >
              <PhoneOff className="size-4.5" />
            </button>
          </>
        ) : snapshot.state === 'failed' ? (
          <>
            <div className="flex-1" />
            <button
              type="button"
              onClick={props.onRetry}
              className="flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent-color)] px-4 text-[14px] font-medium text-white"
            >
              <RotateCcw className="size-4" />
              Try again
            </button>
          </>
        ) : (
          <p className="flex-1 text-[13px] text-muted-foreground">
            {savedTo === 'none' ? (
              'Nothing was said, so nothing was saved.'
            ) : savedTo ? (
              <Link
                href={`/t/${savedTo}`}
                className="font-medium text-[var(--accent-color)] hover:underline"
              >
                Saved in your chat with Hikiuke
              </Link>
            ) : (
              'Saving the call…'
            )}
          </p>
        )}
      </div>
    </section>
  );
}

function Said({
  who,
  text,
  clamp,
  faint,
}: {
  who: string;
  text: string;
  clamp?: boolean;
  faint?: boolean;
}) {
  return (
    <div>
      <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
        {who}
      </p>
      <p
        className={cn(
          'text-[14px] leading-snug',
          clamp && 'line-clamp-3',
          faint && 'text-muted-foreground',
        )}
      >
        {text}
      </p>
    </div>
  );
}

function Entry({ entry, progress }: { entry: CallEntry; progress: Map<string, JobProgress> }) {
  if (entry.kind === 'look')
    return (
      <div className="flex items-start gap-2.5">
        {/* biome-ignore lint/performance/noImgElement: a still taken in this browser, as a data URL */}
        <img
          src={entry.look.thumb}
          alt="The screen Hikiuke looked at"
          className="w-20 shrink-0 rounded-lg border border-border/60"
        />
        <p className="min-w-0 text-[12.5px] leading-snug text-muted-foreground">
          <span className="block text-[11px] font-semibold tracking-wide uppercase">
            Looked at your screen
          </span>
          “{entry.look.question}”
        </p>
      </div>
    );
  if (entry.kind === 'job')
    return (
      <CallJobRow
        job={entry.job}
        progress={entry.job.threadId ? progress.get(entry.job.threadId) : undefined}
      />
    );
  return <Said who={entry.line.role === 'agent' ? 'Hikiuke' : 'You'} text={entry.line.text} />;
}
