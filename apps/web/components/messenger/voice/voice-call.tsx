'use client';

import { queryKeys } from '@hikiuke/api-client/keys';
import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { toast } from 'sonner';
import { useUser } from '@/components/shell/user-context';
import { BrowserEngine, recognitionClass } from './browser-engine';
import { playConnected, playHangUp, startRinging } from './call-sounds';
import {
  type CallEngineHandle,
  type CallJob,
  type CallSnapshot,
  type CallState,
  type CallSummary,
  EMPTY_SNAPSHOT,
} from './call-types';
import { CallWindow } from './call-window';
import { ElevenLabsEngine } from './elevenlabs-engine';
import { useMicPermission } from './use-mic-permission';
import { useScreenShare } from './use-screen-share';

/** The agent has picked up and the call is under way. */
const LIVE_STATES: readonly CallState[] = ['listening', 'thinking', 'speaking'];
/** The ended window stays up this long, so you can see it saved and open the chat. */
const ENDED_CLOSE_MS = 8_000;

type Session =
  | { id: number; engine: 'elevenlabs'; token: string; firstName: string; voiceId: string }
  | { id: number; engine: 'browser' };

interface VoiceContextValue {
  startCall: () => void;
  supported: boolean;
  inCall: boolean;
}

const VoiceContext = createContext<VoiceContextValue>({
  startCall: () => {},
  supported: false,
  inCall: false,
});

export function useVoice() {
  return useContext(VoiceContext);
}

/**
 * Calls with your agent (PLAN M6). A call runs beside the app, never over it: the call window
 * floats while you keep reading threads. ElevenLabs when the server has a key (live speech to
 * speech), the browser's own speech otherwise. Each call gets a fresh engine, so one call's
 * leftovers can't stop the next from connecting.
 */
export function VoiceCallProvider({ children }: { children: ReactNode }) {
  const user = useUser();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [snapshot, setSnapshot] = useState<CallSnapshot>(EMPTY_SNAPSHOT);
  const [muted, setMuted] = useState(false);
  const [expanded, setExpanded] = useState(false);
  /** Where the call's note went: the agent thread's id, 'none' when there was nothing to keep. */
  const [savedTo, setSavedTo] = useState<string | 'none' | null>(null);
  const [supported, setSupported] = useState(false);
  const engine = useRef<CallEngineHandle | null>(null);
  const nextId = useRef(0);
  /** One fallback per call: ElevenLabs couldn't connect, so the browser's own voice takes over. */
  const fellBack = useRef(false);
  const mic = useMicPermission(open);
  const screen = useScreenShare();

  const live = open && !['ended', 'failed', 'unsupported'].includes(snapshot.state);

  // A shared screen never outlives its call.
  const stopSharing = screen.stop;
  useEffect(() => {
    if (!live) stopSharing();
  }, [live, stopSharing]);

  const shareScreen = useCallback(async () => {
    try {
      await screen.start();
    } catch (error) {
      // Closing the browser's picker isn't an error worth telling anyone about.
      if (error instanceof DOMException && error.name === 'NotAllowedError') return;
      toast.error("Couldn't share your screen", {
        description: error instanceof Error ? error.message : undefined,
      });
    }
  }, [screen.start]);

  useEffect(() => {
    setSupported(
      Boolean(navigator.mediaDevices?.getUserMedia) ||
        (Boolean(recognitionClass()) && 'speechSynthesis' in window),
    );
  }, []);

  const startCall = useCallback(async () => {
    if (live) {
      setExpanded(true);
      return;
    }
    nextId.current += 1;
    const id = nextId.current;
    fellBack.current = false;
    setSnapshot(EMPTY_SNAPSHOT);
    setMuted(false);
    setExpanded(false);
    setSavedTo(null);
    setSession(null);
    setOpen(true);
    const body = (await fetch('/api/v1/voice/session')
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)) as
      | { engine: 'browser' }
      | { engine: 'elevenlabs'; token: string; firstName: string; voiceId: string }
      | null;
    if (!body) {
      setSnapshot({
        ...EMPTY_SNAPSHOT,
        state: 'failed',
        failure: "Couldn't reach the app to start the call. Check your connection and try again.",
      });
      return;
    }
    setSession(body.engine === 'elevenlabs' ? { id, ...body } : { id, engine: 'browser' });
  }, [live]);

  const onJob = useCallback(
    (_job: CallJob) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.threads(user.id) });
    },
    [queryClient, user.id],
  );

  const onEnded = useCallback(
    async (summary: CallSummary) => {
      playHangUp();
      if (summary.lines.length === 0 && !summary.conversationId) {
        setSavedTo('none');
        return;
      }
      const response = await fetch('/api/v1/voice/end', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          seconds: summary.seconds,
          transcript: summary.lines,
          opened: summary.jobs,
          ...(summary.conversationId ? { conversationId: summary.conversationId } : {}),
        }),
      }).catch(() => null);
      const saved = (await response?.json().catch(() => null)) as { threadId?: string } | null;
      setSavedTo(saved?.threadId ?? 'none');
      void queryClient.invalidateQueries({ queryKey: queryKeys.threadPrefix(user.id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.threads(user.id) });
    },
    [queryClient, user.id],
  );

  const onCouldNotConnect = useCallback((reason: string) => {
    const browserSpeech = Boolean(recognitionClass()) && 'speechSynthesis' in window;
    if (!fellBack.current && browserSpeech) {
      fellBack.current = true;
      nextId.current += 1;
      setSnapshot(EMPTY_SNAPSHOT);
      setSession({ id: nextId.current, engine: 'browser' });
      toast("Using your browser's voice", {
        description:
          "The voice service didn't answer, so this call runs on your browser's own speech.",
      });
      return;
    }
    setSnapshot({ ...EMPTY_SNAPSHOT, state: 'failed', failure: reason });
  }, []);

  const register = useCallback((handle: CallEngineHandle | null) => {
    engine.current = handle;
  }, []);

  // Ring while it connects and until the agent says hello (not while the browser asks for the mic).
  const ringing = open && snapshot.state === 'starting' && mic !== 'prompt';
  useEffect(() => {
    if (!ringing) return;
    return startRinging();
  }, [ringing]);

  // A soft chime the moment the ringing gives way to a live call.
  const answered = open && LIVE_STATES.includes(snapshot.state);
  useEffect(() => {
    if (answered) playConnected();
  }, [answered]);

  const close = useCallback(() => {
    setOpen(false);
    setSession(null);
  }, []);

  useEffect(() => {
    if (!open || snapshot.state !== 'ended') return;
    const timer = setTimeout(close, ENDED_CLOSE_MS);
    return () => clearTimeout(timer);
  }, [close, open, snapshot.state]);

  return (
    <VoiceContext.Provider value={{ startCall: () => void startCall(), supported, inCall: live }}>
      {children}
      {session?.engine === 'elevenlabs' && (
        <ElevenLabsEngine
          key={session.id}
          token={session.token}
          firstName={session.firstName}
          voiceId={session.voiceId}
          muted={muted}
          onSnapshot={setSnapshot}
          onJob={onJob}
          onEnded={onEnded}
          onCouldNotConnect={onCouldNotConnect}
          screen={{ shared: screen.shared, grab: screen.grab }}
          register={register}
        />
      )}
      {session?.engine === 'browser' && (
        <BrowserEngine
          key={session.id}
          muted={muted}
          onSnapshot={setSnapshot}
          onJob={onJob}
          onEnded={onEnded}
          register={register}
        />
      )}
      {open && (
        <CallWindow
          snapshot={snapshot}
          muted={muted}
          micWaiting={mic === 'prompt'}
          expanded={expanded}
          savedTo={savedTo}
          engine={engine}
          onToggleMute={() => setMuted((m) => !m)}
          onHangUp={() => (engine.current ? engine.current.hangUp() : close())}
          onToggleExpand={() => setExpanded((e) => !e)}
          onClose={close}
          onRetry={() => void startCall()}
          screenShare={{
            // Only the ElevenLabs agent can look; the browser's own speech can't.
            available: screen.supported && session?.engine === 'elevenlabs',
            shared: screen.shared,
            onShare: () => void shareScreen(),
            onStop: screen.stop,
          }}
        />
      )}
    </VoiceContext.Provider>
  );
}
