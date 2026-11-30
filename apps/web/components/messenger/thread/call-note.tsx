'use client';

import type { AgentNoteView } from '@hikiuke/api-client/types';
import { cn } from 'cn';
import { ChevronDown, Loader2 } from 'lucide-react';
import { useRef, useState } from 'react';

interface CallLine {
  role: 'owner' | 'agent';
  text: string;
  /** Seconds into the call, when the voice service gave it. */
  seconds?: number;
}

const SECONDS_PER_MINUTE = 60;

function stamp(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / SECONDS_PER_MINUTE)}:${String(whole % SECONDS_PER_MINUTE).padStart(2, '0')}`;
}

/**
 * A call's note (PLAN M6, Abu: "if you make a call, it sends you recordings"): the recording to
 * play, and the transcript, where tapping a line plays the call from that moment.
 */
export function CallNote({ note }: { note: AgentNoteView }) {
  const [open, setOpen] = useState(false);
  const [playingAt, setPlayingAt] = useState<number | null>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const transcript = (note.data.transcript as CallLine[] | undefined) ?? [];
  const hasRecording = typeof note.data.recordingKey === 'string';
  const pending = note.data.recordingState === 'pending';

  function playFrom(seconds: number) {
    const el = audio.current;
    if (!el) return;
    el.currentTime = seconds;
    void el.play();
  }

  return (
    <div className="mt-2 space-y-2">
      {hasRecording ? (
        // biome-ignore lint/a11y/useMediaCaption: the transcript below is the caption
        <audio
          ref={audio}
          controls
          preload="metadata"
          src={`/api/v1/voice/recording/${note.id}`}
          onTimeUpdate={(e) => setPlayingAt(e.currentTarget.currentTime)}
          className="h-10 w-full"
        />
      ) : pending ? (
        <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" />
          Saving the recording…
        </p>
      ) : null}
      {transcript.length > 0 && (
        <>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--accent-color)]"
          >
            {open ? 'Hide the transcript' : 'Read the transcript'}
            <ChevronDown className={`size-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
          {open && (
            <ol className="space-y-1 border-t border-border pt-2 text-[13.5px] leading-snug">
              {transcript.map((line, i) => {
                const next = transcript[i + 1]?.seconds ?? Number.POSITIVE_INFINITY;
                const speaking =
                  playingAt !== null &&
                  line.seconds !== undefined &&
                  playingAt >= line.seconds &&
                  playingAt < next;
                const seekable = hasRecording && line.seconds !== undefined;
                return (
                  // biome-ignore lint/suspicious/noArrayIndexKey: a transcript line's place is its identity
                  <li key={i}>
                    <button
                      type="button"
                      disabled={!seekable}
                      onClick={() => line.seconds !== undefined && playFrom(line.seconds)}
                      className={cn(
                        'w-full rounded-lg px-1.5 py-1 text-left',
                        seekable && 'hover:bg-foreground/[0.05]',
                        speaking && 'bg-[var(--accent-color)]/15',
                      )}
                    >
                      {line.seconds !== undefined && (
                        <span className="mr-1.5 font-mono text-[11.5px] text-muted-foreground">
                          {stamp(line.seconds)}
                        </span>
                      )}
                      <span className="font-semibold">
                        {line.role === 'owner' ? 'You' : 'Hikiuke'}:{' '}
                      </span>
                      {line.text}
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </>
      )}
    </div>
  );
}
