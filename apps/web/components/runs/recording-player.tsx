'use client';

import { cn } from 'cn';
import { Download, Maximize2, Pause, Play } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { ReplayFrame } from '@/lib/replay-frames';

/** How long each step stays on screen at 1×. */
const STEP_MS = 1_600;
const SPEEDS = [1, 2, 4] as const;
const VIDEO_WIDTH = 1280;
const VIDEO_HEIGHT = 800;
const VIDEO_FPS = 30;
const CAPTION_HEIGHT = 84;
const CAPTION_FONT = '600 26px -apple-system, "SF Pro Text", system-ui, sans-serif';
const CAPTION_PADDING = 28;

/** The owner's own frames route, unless a public replay page passes its own. */
function ownFrames(runId: string): string {
  return `/api/v1/runs/${runId}/frames`;
}

function frameUrl(base: string, key: string) {
  return `${base}?key=${encodeURIComponent(key)}`;
}

async function loadBitmap(url: string): Promise<ImageBitmap> {
  const response = await fetch(url);
  return createImageBitmap(await response.blob());
}

/**
 * Turns the steps into a video file in the browser (messenger.md §10): each step's picture with
 * its caption, held for a beat. Nothing leaves the owner's device to make it.
 */
async function renderVideo(base: string, frames: readonly ReplayFrame[]): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = VIDEO_WIDTH;
  canvas.height = VIDEO_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No canvas');
  const bitmaps = await Promise.all(frames.map((f) => loadBitmap(frameUrl(base, f.key))));
  const stream = canvas.captureStream(VIDEO_FPS);
  const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => chunks.push(event.data);
  const done = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });
  recorder.start();
  for (const [i, bitmap] of bitmaps.entries()) {
    const area = VIDEO_HEIGHT - CAPTION_HEIGHT;
    const scale = Math.min(VIDEO_WIDTH / bitmap.width, area / bitmap.height);
    const w = bitmap.width * scale;
    const h = bitmap.height * scale;
    ctx.fillStyle = '#0b0b0e';
    ctx.fillRect(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);
    ctx.drawImage(bitmap, (VIDEO_WIDTH - w) / 2, (area - h) / 2, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.font = CAPTION_FONT;
    ctx.textBaseline = 'middle';
    const caption = `${i + 1}/${frames.length}  ${frames[i]?.text ?? ''}`;
    ctx.fillText(
      caption,
      CAPTION_PADDING,
      area + CAPTION_HEIGHT / 2,
      VIDEO_WIDTH - CAPTION_PADDING * 2,
    );
    await new Promise((resolve) => setTimeout(resolve, STEP_MS));
  }
  recorder.stop();
  await done;
  return new Blob(chunks, { type: 'video/webm' });
}

/**
 * The recording of a browser job (messenger.md §10): every step as a picture with what the agent
 * did, played like a video. Works for finished, failed and stopped jobs alike.
 */
export function RecordingPlayer({
  runId,
  frames,
  compact = false,
  frameBase,
}: {
  runId: string;
  frames: ReplayFrame[];
  /** Where frames are fetched from; a public replay page uses its link's own route. */
  frameBase?: string;
  /** In a chat bubble: a poster with a play button until it starts. */
  compact?: boolean;
}) {
  const [index, setIndex] = useState(compact ? 0 : frames.length - 1);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [started, setStarted] = useState(!compact);
  const [rendering, setRendering] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const base = frameBase ?? ownFrames(runId);
  const current = frames[Math.min(Math.max(index, 0), frames.length - 1)];

  // Warm the cache so playback doesn't stall between steps.
  useEffect(() => {
    if (!started) return;
    for (const f of frames) {
      const img = new Image();
      img.src = frameUrl(base, f.key);
    }
  }, [frames, base, started]);

  useEffect(() => {
    if (!playing) return;
    if (index >= frames.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setIndex((i) => i + 1), STEP_MS / speed);
    return () => clearTimeout(timer);
  }, [playing, index, frames.length, speed]);

  const play = useCallback(() => {
    setStarted(true);
    if (index >= frames.length - 1) setIndex(0);
    setPlaying(true);
  }, [index, frames.length]);

  async function download() {
    if (typeof MediaRecorder === 'undefined') {
      toast.error("This browser can't make a video file");
      return;
    }
    setRendering(true);
    try {
      const blob = await renderVideo(base, frames);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `hikiuke-recording-${runId.slice(0, 8)}.webm`;
      link.click();
      URL.revokeObjectURL(link.href);
    } catch {
      toast.error("Couldn't make the video", { description: 'Try again in a moment.' });
    } finally {
      setRendering(false);
    }
  }

  if (!current) return null;

  return (
    <div ref={box} className="overflow-hidden rounded-2xl bg-[#0b0b0e] text-white">
      <div className="relative">
        {/* biome-ignore lint/performance/noImgElement: private frames from an authenticated route. */}
        <img
          src={frameUrl(base, current.key)}
          alt={current.text}
          className="block aspect-[16/10] w-full object-contain"
        />
        <span className="absolute top-2.5 left-2.5 rounded-full bg-black/55 px-2.5 py-1 text-[11.5px] font-semibold backdrop-blur">
          Recording · {Math.min(index, frames.length - 1) + 1}/{frames.length}
        </span>
        {started && (
          <p className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-3.5 pt-8 pb-2.5 text-[13.5px] leading-snug">
            {current.text}
          </p>
        )}
        {!started && (
          <button
            type="button"
            onClick={play}
            className="absolute inset-0 flex items-center justify-center bg-black/35 transition-colors hover:bg-black/25"
            aria-label="Play the recording"
          >
            <span className="flex size-16 items-center justify-center rounded-full bg-white/90 text-[#0b0b0e] shadow-lg">
              <Play className="ml-1 size-7 fill-current" />
            </span>
          </button>
        )}
      </div>
      <div className="flex items-center gap-2 px-2.5 py-2">
        <button
          type="button"
          onClick={() => (playing ? setPlaying(false) : play())}
          className="flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
          aria-label={playing ? 'Pause' : 'Play'}
        >
          {playing ? (
            <Pause className="size-4 fill-current" />
          ) : (
            <Play className="size-4 fill-current" />
          )}
        </button>
        <div className="flex h-8 min-w-0 flex-1 items-center gap-[3px]">
          {frames.map((f, i) => (
            <button
              key={f.seq}
              type="button"
              onClick={() => {
                setStarted(true);
                setPlaying(false);
                setIndex(i);
              }}
              aria-label={`Step ${i + 1}: ${f.text}`}
              title={f.text}
              className={cn(
                'h-1.5 flex-1 rounded-full transition-colors',
                i <= index ? 'bg-[var(--accent-color)]' : 'bg-white/20 hover:bg-white/35',
              )}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length] ?? 1)}
          className="shrink-0 rounded-full px-2 py-1 font-mono text-[12px] hover:bg-white/10"
          aria-label="Playback speed"
        >
          {speed}×
        </button>
        <button
          type="button"
          onClick={() => void box.current?.requestFullscreen()}
          className="flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
          aria-label="Full screen"
        >
          <Maximize2 className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => void download()}
          disabled={rendering}
          className="flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-50"
          aria-label="Download the video"
          title={rendering ? 'Making the video…' : 'Download the video'}
        >
          <Download className={cn('size-4', rendering && 'animate-pulse')} />
        </button>
      </div>
    </div>
  );
}
