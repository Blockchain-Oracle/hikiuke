'use client';

import { ConversationProvider } from '@elevenlabs/react';
import { cn } from 'cn';
import { Mic, MicOff, PhoneOff } from 'lucide-react';
import Link from 'next/link';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ThreadAvatar } from '../thread-avatar';
import { useElevenLabsCall } from './use-elevenlabs-call';
import { useMicPermission } from './use-mic-permission';
import { type CallState, useVoiceCall } from './use-voice-call';

const STATUS: Record<CallState, string> = {
  idle: '',
  starting: 'Calling…',
  listening: 'Listening',
  thinking: 'Thinking',
  speaking: 'Speaking',
  ended: 'Call ended',
  unsupported: '',
};
const ENDED_CLOSE_MS = 1_400;
const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;
const TICK_MS = 1000;

function useElapsed(startedAt: number | null, running: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, [running]);
  if (!startedAt) return '0:00';
  const total = Math.max(0, Math.round((now - startedAt) / MS_PER_SECOND));
  return `${Math.floor(total / SECONDS_PER_MINUTE)}:${String(total % SECONDS_PER_MINUTE).padStart(2, '0')}`;
}

interface VoiceContextValue {
  startCall: () => void;
  supported: boolean;
}

const VoiceContext = createContext<VoiceContextValue>({ startCall: () => {}, supported: false });

export function useVoice() {
  return useContext(VoiceContext);
}

/**
 * Wraps the app so a call can start from anywhere. ElevenLabs needs its provider above the hook;
 * the browser engine needs nothing.
 */
export function VoiceCallProvider({ children }: { children: ReactNode }) {
  return (
    <ConversationProvider>
      <VoiceCall>{children}</VoiceCall>
    </ConversationProvider>
  );
}

/** The call screen, over everything, like a Telegram call: you, your agent, captions, hang up. */
function VoiceCall({ children }: { children: ReactNode }) {
  const browserCall = useVoiceCall();
  const elevenCall = useElevenLabsCall();
  // ElevenLabs when the server has a key (live speech to speech); otherwise the browser's own speech.
  const [engine, setEngine] = useState<'browser' | 'elevenlabs'>('browser');
  const call = engine === 'elevenlabs' ? elevenCall : browserCall;
  const [open, setOpen] = useState(false);
  const [supported, setSupported] = useState(false);
  const running = open && call.state !== 'ended' && call.state !== 'unsupported';
  const elapsed = useElapsed(call.startedAt, running);
  const mic = useMicPermission(open);
  // The browser's own prompt is up and the page can't point at it, so say what it's waiting for.
  const waitingForMic = call.state === 'starting' && mic === 'prompt';

  useEffect(() => {
    const w = window as unknown as {
      SpeechRecognition?: unknown;
      webkitSpeechRecognition?: unknown;
    };
    setSupported(
      Boolean(navigator.mediaDevices?.getUserMedia) ||
        (Boolean(w.SpeechRecognition ?? w.webkitSpeechRecognition) && 'speechSynthesis' in window),
    );
  }, []);

  useEffect(() => {
    if (call.state !== 'ended' || !open) return;
    const timer = setTimeout(() => setOpen(false), ENDED_CLOSE_MS);
    return () => clearTimeout(timer);
  }, [call.state, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') void call.end();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, call]);

  const startCall = async () => {
    setOpen(true);
    const session = (await fetch('/api/v1/voice/session')
      .then((r) => r.json())
      .catch(() => ({ engine: 'browser' }))) as
      | { engine: 'browser' }
      | { engine: 'elevenlabs'; token: string; firstName: string };
    if (session.engine === 'elevenlabs') {
      setEngine('elevenlabs');
      try {
        await elevenCall.start(session.token, session.firstName);
      } catch {
        setOpen(false);
        toast.error('Microphone blocked', {
          description: 'Allow the microphone for this site in your browser, then call again.',
        });
      }
      return;
    }
    setEngine('browser');
    void browserCall.start();
  };
  const last = call.lines.at(-1);
  const pulsing = call.state === 'speaking' || call.state === 'listening';

  return (
    <VoiceContext.Provider value={{ startCall: () => void startCall(), supported }}>
      {children}
      {open && (
        <div className="fixed inset-0 z-[60] flex flex-col items-center justify-between bg-[#0b0b0e]/88 px-6 py-12 text-white backdrop-blur-2xl">
          <div className="text-center">
            <p className="text-[13px] tracking-wide text-white/55 uppercase">Voice call</p>
          </div>
          <div className="flex flex-col items-center">
            <div className="relative flex items-center justify-center">
              {pulsing && (
                <>
                  <span
                    className={cn(
                      'absolute size-44 rounded-full bg-[var(--accent-color)]/25',
                      call.state === 'speaking'
                        ? 'animate-ping [animation-duration:1.6s]'
                        : 'animate-pulse',
                    )}
                  />
                  <span className="absolute size-36 rounded-full bg-[var(--accent-color)]/30" />
                </>
              )}
              <ThreadAvatar avatar="hikiuke" size="lg" className="relative" />
            </div>
            <p className="mt-8 text-[26px] font-semibold">Hikiuke</p>
            <p className="mt-1 text-[15px] text-white/65">
              {call.state === 'unsupported'
                ? 'Voice needs Chrome, Edge or Safari on this device.'
                : waitingForMic
                  ? 'Allow the microphone in your browser to start talking'
                  : `${STATUS[call.state]}${call.state !== 'ended' && call.state !== 'starting' ? ` · ${elapsed}` : ''}`}
            </p>
            <div className="mt-8 min-h-[72px] max-w-md text-center text-[17px] leading-snug">
              {call.interim ? (
                <p className="text-white/75">{call.interim}</p>
              ) : last ? (
                <p className={last.role === 'agent' ? 'text-white' : 'text-white/75'}>
                  {last.text}
                </p>
              ) : null}
            </div>
            {call.opened.length > 0 && (
              <div className="mt-4 flex max-w-md flex-wrap justify-center gap-2">
                {call.opened.map((job) =>
                  job.threadId ? (
                    <Link
                      key={`${job.threadId}`}
                      href={`/t/${job.threadId}`}
                      className="rounded-full bg-white/12 px-3 py-1.5 text-[13px] hover:bg-white/20"
                    >
                      Opened: {job.title}
                    </Link>
                  ) : null,
                )}
              </div>
            )}
          </div>
          <div className="flex items-center gap-10">
            <button
              type="button"
              onClick={call.toggleMute}
              disabled={!running}
              className={cn(
                'flex size-16 items-center justify-center rounded-full transition-colors disabled:opacity-40',
                call.muted ? 'bg-white text-[#0b0b0e]' : 'bg-white/14 hover:bg-white/22',
              )}
              aria-label={call.muted ? 'Unmute' : 'Mute'}
            >
              {call.muted ? <MicOff className="size-6" /> : <Mic className="size-6" />}
            </button>
            <button
              type="button"
              onClick={() => (call.state === 'unsupported' ? setOpen(false) : void call.end())}
              className="flex size-16 items-center justify-center rounded-full bg-failed transition-transform hover:scale-105"
              aria-label="Hang up"
            >
              <PhoneOff className="size-6" />
            </button>
          </div>
        </div>
      )}
    </VoiceContext.Provider>
  );
}
