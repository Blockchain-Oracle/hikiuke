'use client';

import { ConversationProvider, useConversation } from '@elevenlabs/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type JobProgress, useJobProgress } from './call-jobs';
import {
  type CallEngineHandle,
  type CallEntry,
  type CallJob,
  type CallSnapshot,
  type CallState,
  type CallSummary,
  jobsOf,
  linesOf,
  spokenText,
} from './call-types';
import type { ScreenPicture, SharedScreen } from './use-screen-share';

/** No answer from ElevenLabs by then: stop ringing and say so, instead of a silent call. */
const CONNECT_TIMEOUT_MS = 20_000;
/** Connected but the agent hasn't spoken yet: treat it as answered after this long. */
const ANSWER_GRACE_MS = 6_000;
const MS_PER_SECOND = 1000;
/** While muted, how often to tell ElevenLabs the owner is still on the call. */
const STILL_HERE_MS = 4_000;
const MUTED_NOTE =
  'The owner muted their microphone. Wait quietly until they speak again: do not ask if they are still there and do not end the call.';
const UNMUTED_NOTE = 'The owner unmuted their microphone.';
/** A working job's step is passed on at most this often, so the agent's context isn't flooded. */
const STEP_NOTE_MIN_MS = 6_000;

export interface ScreenAccess {
  readonly shared: SharedScreen | null;
  readonly grab: () => Promise<ScreenPicture | null>;
}

/** What the agent is told about a job it opened, in words it can repeat. */
function jobNote(title: string, progress: JobProgress): string | null {
  switch (progress.state) {
    case 'working':
      return `Update on the job "${title}": ${progress.line}.`;
    case 'waiting':
      return `The job "${title}" is waiting for the owner to decide something in the app.`;
    case 'done':
      return `The job "${title}" just finished: ${progress.line}`;
    case 'failed':
      return `The job "${title}" didn't finish: ${progress.line}`;
    default:
      return null;
  }
}

/** "Monday 30 November 2026, 17:20 (Africa/Lagos)": so "tomorrow at 3" means a real date. */
function todayLabel(): string {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const now = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());
  return `${now} (${zone})`;
}

interface EngineProps {
  token: string;
  firstName: string;
  /** The voice the owner picked (Settings › Voice), sent as this call's override. */
  voiceId: string;
  muted: boolean;
  onSnapshot: (snapshot: CallSnapshot) => void;
  onJob: (job: CallJob) => void;
  onEnded: (summary: CallSummary) => void;
  /** ElevenLabs never answered (no credit left, a network block): the parent can try another way. */
  onCouldNotConnect: (reason: string) => void;
  /** The screen the owner is sharing, if any, and a way to take one still picture of it. */
  screen: ScreenAccess;
  register: (handle: CallEngineHandle | null) => void;
}

/**
 * A live speech-to-speech call through ElevenLabs Agents (PLAN M6). ElevenLabs hears and speaks,
 * Claude thinks, and the agent's two tools (open a job, say what's going on) run here as the
 * signed-in owner. Mounted fresh for every call (the parent keys it), so nothing from the last
 * call's session can stop the next one from connecting.
 */
export function ElevenLabsEngine(props: EngineProps) {
  return (
    <ConversationProvider>
      <Session {...props} />
    </ConversationProvider>
  );
}

function Session({
  token,
  firstName,
  voiceId,
  muted,
  onSnapshot,
  onJob,
  onEnded,
  onCouldNotConnect,
  screen,
  register,
}: EngineProps) {
  const [entries, setEntries] = useState<CallEntry[]>([]);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [answered, setAnswered] = useState(false);
  /** The agent has spoken at least once: from then on a drop is a call that ended, not a refusal. */
  const heardAgent = useRef(false);
  // Client tools are fixed when the call starts, so they read the screen through a ref.
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const [working, setWorking] = useState(false);
  const [ended, setEnded] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const entriesRef = useRef<CallEntry[]>([]);
  const conversationId = useRef<string | null>(null);
  const startedRef = useRef<number | null>(null);
  const finished = useRef(false);
  const mounted = useRef(false);
  const began = useRef(false);
  const mutedBefore = useRef(false);
  const jobNotes = useRef(new Map<string, { state: string; line: string; at: number }>());

  const add = useCallback((entry: CallEntry) => {
    entriesRef.current = [...entriesRef.current, entry];
    setEntries(entriesRef.current);
  }, []);

  const finish = useCallback(
    (reason: string | null) => {
      if (finished.current) return;
      finished.current = true;
      setEnded(true);
      if (reason) setFailure(reason);
      onEnded({
        seconds: startedRef.current
          ? Math.round((Date.now() - startedRef.current) / MS_PER_SECOND)
          : 0,
        lines: linesOf(entriesRef.current),
        jobs: jobsOf(entriesRef.current),
        conversationId: conversationId.current,
      });
    },
    [onEnded],
  );

  /** It never connected: nothing to save; the parent decides whether to try the browser's voice. */
  const couldNotConnect = useCallback(
    (reason: string) => {
      if (finished.current) return;
      finished.current = true;
      setEnded(true);
      onCouldNotConnect(reason);
    },
    [onCouldNotConnect],
  );

  /** Both job tools post to the app as the owner, add the job to the call, and tell the agent. */
  const openJob = useCallback(
    async (path: string, params: object, said: (title: string) => string) => {
      setWorking(true);
      try {
        const response = await fetch(path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        });
        const body = (await response.json().catch(() => null)) as
          | { ok: true; threadId: string | null; title: string }
          | { ok: false; reason: string }
          | null;
        if (!body?.ok) {
          return `It didn't start: ${body && !body.ok ? body.reason : 'the app did not answer'}. Tell them, and offer to try again.`;
        }
        const job = { threadId: body.threadId, title: body.title };
        add({ kind: 'job', job });
        onJob(job);
        return said(body.title);
      } finally {
        setWorking(false);
      }
    },
    [add, onJob],
  );

  const conversation = useConversation({
    micMuted: muted,
    clientTools: {
      create_job: (params: { request: string; title?: string }) =>
        openJob(
          '/api/v1/voice/job',
          params,
          (title) => `Started. It has its own thread called "${title}".`,
        ),
      schedule_call: async (params: { when: string; topic: string }) => {
        const response = await fetch('/api/v1/calls', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        });
        const body = (await response.json().catch(() => null)) as
          | { ok: true; label: string }
          | { error?: { message?: string } }
          | null;
        if (!body || !('ok' in body)) {
          const reason = body && 'error' in body ? body.error?.message : null;
          return `It wasn't set up: ${reason ?? 'the app did not answer'}. Tell them.`;
        }
        return `A card for ${body.label} is in their Hikiuke chat. It isn't booked until they confirm the time there.`;
      },
      schedule_job: (params: { request: string; title: string; time: string }) =>
        openJob(
          '/api/v1/voice/routine',
          params,
          (title) =>
            `Set up: "${title}". It's running once now and will post in its own thread each day.`,
        ),
      look_at_screen: async ({ question }: { question: string }) => {
        const access = screenRef.current;
        if (!access.shared) {
          return "They aren't sharing a screen right now. Tell them to press Share screen in the call window.";
        }
        setWorking(true);
        try {
          const shot = await access.grab();
          if (!shot) return "The screen couldn't be captured just now. Ask them to share it again.";
          const response = await fetch('/api/v1/voice/look', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ picture: shot.picture, question }),
          });
          const body = (await response.json().catch(() => null)) as
            | { ok: true; answer: string }
            | { error?: { message?: string } }
            | null;
          if (!body || !('ok' in body)) {
            const reason = body && 'error' in body ? body.error?.message : null;
            return `Looking didn't work: ${reason ?? 'the app did not answer'}. Say so.`;
          }
          add({ kind: 'look', look: { thumb: shot.thumb, question, answer: body.answer } });
          return `What's on their screen: ${body.answer}`;
        } finally {
          setWorking(false);
        }
      },
      get_status: async () => {
        const response = await fetch('/api/v1/voice/status');
        const body = (await response.json().catch(() => null)) as { status?: string } | null;
        return body?.status ?? "I couldn't check just now.";
      },
    },
    onConnect: ({ conversationId: id }) => {
      conversationId.current = id;
      startedRef.current = Date.now();
      setStartedAt(startedRef.current);
    },
    onMessage: (message) => {
      const text = message.role === 'agent' ? spokenText(message.message) : message.message.trim();
      if (message.role === 'agent') {
        heardAgent.current = true;
        setAnswered(true);
      }
      if (!text) return;
      add({ kind: 'line', line: { role: message.role === 'user' ? 'owner' : 'agent', text } });
    },
    onDisconnect: (details) => {
      // Dropped before the agent said a word, and not by the owner: the service refused the call
      // (no credit left, the agent unavailable). That's "couldn't connect", not a finished call.
      if (details.reason !== 'user' && !heardAgent.current) {
        couldNotConnect("The call couldn't connect. Try again.");
        return;
      }
      finish(null);
    },
    onError: (message) => {
      if (!heardAgent.current) couldNotConnect(`The call couldn't connect: ${message}`);
    },
  });

  const conversationRef = useRef(conversation);
  conversationRef.current = conversation;

  // Start once. React's development double mount re-runs this effect on the same instance, so
  // the session is only ended when the component is really gone (checked a tick later).
  useEffect(() => {
    mounted.current = true;
    if (!began.current) {
      began.current = true;
      void (async () => {
        try {
          const probe = await navigator.mediaDevices.getUserMedia({ audio: true });
          for (const track of probe.getTracks()) track.stop();
        } catch {
          finish('Microphone blocked. Allow it for this site in your browser, then call again.');
          return;
        }
        conversationRef.current.startSession({
          conversationToken: token,
          connectionType: 'webrtc',
          dynamicVariables: { first_name: firstName, today: todayLabel() },
          overrides: { tts: { voiceId } },
        });
      })();
    }
    return () => {
      mounted.current = false;
      setTimeout(() => {
        if (!mounted.current) conversationRef.current.endSession();
      }, 0);
    };
  }, [finish, firstName, token, voiceId]);

  // Watch it while you talk: the agent hears how its jobs are going, so "what are you doing?"
  // gets a current answer, and it can say when one finishes or needs the owner.
  const callJobs = useMemo(() => jobsOf(entries), [entries]);
  const progress = useJobProgress(callJobs);
  const connectedNow = conversation.status === 'connected';
  useEffect(() => {
    if (!connectedNow) return;
    const now = Date.now();
    for (const job of callJobs) {
      const p = job.threadId ? progress.get(job.threadId) : undefined;
      if (!p || !job.threadId) continue;
      const last = jobNotes.current.get(job.threadId);
      const changedState = last?.state !== p.state;
      const changedStep = last?.line !== p.line && now - (last?.at ?? 0) >= STEP_NOTE_MIN_MS;
      if (!changedState && !changedStep) continue;
      const note = jobNote(job.title, p);
      jobNotes.current.set(job.threadId, { state: p.state, line: p.line, at: now });
      if (note) conversationRef.current.sendContextualUpdate(note);
    }
  }, [callJobs, connectedNow, progress]);

  // The agent knows when the owner starts or stops sharing, so it can say it sees the screen.
  const sharedLabel = screen.shared?.label ?? null;
  const sharedBefore = useRef<string | null>(null);
  useEffect(() => {
    if (!connectedNow || sharedLabel === sharedBefore.current) return;
    conversationRef.current.sendContextualUpdate(
      sharedLabel
        ? `The owner started sharing ${sharedLabel} with you. Look only when they ask.`
        : 'The owner stopped sharing their screen.',
    );
    sharedBefore.current = sharedLabel;
  }, [connectedNow, sharedLabel]);

  // Muted means "hold on", not "I'm gone": tell the agent, and keep signalling that you're still
  // here so its silence timeout doesn't hang up on you.
  const connected = conversation.status === 'connected';
  useEffect(() => {
    if (!connected) return;
    const live = conversationRef.current;
    if (!muted) {
      if (mutedBefore.current) live.sendContextualUpdate(UNMUTED_NOTE);
      mutedBefore.current = false;
      return;
    }
    mutedBefore.current = true;
    live.sendContextualUpdate(MUTED_NOTE);
    live.sendUserActivity();
    const timer = setInterval(() => conversationRef.current.sendUserActivity(), STILL_HERE_MS);
    return () => clearInterval(timer);
  }, [connected, muted]);

  // Ringing stops when the agent says hello; a connected call that stays quiet counts as answered.
  useEffect(() => {
    if (startedAt === null || answered) return;
    const timer = setTimeout(() => setAnswered(true), ANSWER_GRACE_MS);
    return () => clearTimeout(timer);
  }, [answered, startedAt]);

  useEffect(() => {
    if (startedAt !== null || ended) return;
    const timer = setTimeout(() => {
      conversationRef.current.endSession();
      couldNotConnect("Hikiuke didn't pick up. Check your connection and try again.");
    }, CONNECT_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [couldNotConnect, ended, startedAt]);

  const handle = useMemo<CallEngineHandle>(
    () => ({
      hangUp: () => {
        conversationRef.current.endSession();
        // A call that never connected gets no disconnect event.
        if (!startedRef.current) finish(null);
      },
      levels: () => {
        try {
          return {
            input: conversationRef.current.getInputVolume(),
            output: conversationRef.current.getOutputVolume(),
          };
        } catch {
          return { input: 0, output: 0 };
        }
      },
    }),
    [finish],
  );

  useEffect(() => {
    register(handle);
    return () => register(null);
  }, [handle, register]);

  const state: CallState = failure
    ? 'failed'
    : ended
      ? 'ended'
      : conversation.status !== 'connected' || !answered
        ? 'starting'
        : conversation.isSpeaking
          ? 'speaking'
          : working
            ? 'thinking'
            : 'listening';

  useEffect(() => {
    onSnapshot({ state, entries, interim: '', startedAt, failure });
  }, [entries, failure, onSnapshot, startedAt, state]);

  return null;
}
