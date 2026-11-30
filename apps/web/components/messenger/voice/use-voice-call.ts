'use client';

import { queryKeys } from '@hikiuke/api-client/keys';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useUser } from '@/components/shell/user-context';

/**
 * A voice call with your agent (PLAN M6, Abu: "voice to voice, like a call"): the browser hears
 * you, Hikiuke answers out loud, and the conversation keeps going until you hang up. After a
 * silence it offers to hang up; after another, it says goodbye and ends. Jobs it opens get their
 * own threads and a pop-up that says so.
 */

export type CallState =
  | 'idle'
  | 'starting'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'ended'
  | 'unsupported';

export interface CallLine {
  role: 'owner' | 'agent';
  text: string;
}

interface Opened {
  threadId: string | null;
  title: string;
}

/** Silence before it offers to hang up, then before it says goodbye. */
const SILENCE_PROMPT_MS = 9_000;
const SILENCE_END_MS = 7_000;
const OFFER_HANG_UP = "I can hang up now if there's nothing else.";
const GOODBYE = "Okay, I'll carry on with it. Talk soon.";
const PREFERRED_VOICES = [
  /samantha/i,
  /google uk english female/i,
  /aria/i,
  /natural/i,
  /premium/i,
];
const MS_PER_SECOND = 1000;

interface RecognitionResultList {
  length: number;
  [index: number]: { isFinal: boolean; 0: { transcript: string } };
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: { resultIndex: number; results: RecognitionResultList }) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
}

function recognitionClass(): (new () => Recognition) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function pickVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'));
  for (const pattern of PREFERRED_VOICES) {
    const match = voices.find((v) => pattern.test(v.name));
    if (match) return match;
  }
  return voices[0] ?? null;
}

export function useVoiceCall() {
  const user = useUser();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [state, setState] = useState<CallState>('idle');
  const [lines, setLines] = useState<CallLine[]>([]);
  const [interim, setInterim] = useState('');
  const [muted, setMuted] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [opened, setOpened] = useState<Opened[]>([]);

  const recognition = useRef<Recognition | null>(null);
  const silenceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const offeredHangUp = useRef(false);
  const live = useRef(false);
  const linesRef = useRef<CallLine[]>([]);
  const openedRef = useRef<Opened[]>([]);
  const mutedRef = useRef(false);
  /** What the call is doing right now; recognition restarts only while it is listening. */
  const phase = useRef<CallState>('idle');

  const addLine = useCallback((line: CallLine) => {
    linesRef.current = [...linesRef.current, line];
    setLines(linesRef.current);
  }, []);

  const clearSilence = useCallback(() => {
    if (silenceTimer.current) clearTimeout(silenceTimer.current);
    silenceTimer.current = null;
  }, []);

  const end = useCallback(async () => {
    if (!live.current) return;
    live.current = false;
    phase.current = 'ended';
    clearSilence();
    recognition.current?.abort();
    window.speechSynthesis.cancel();
    setState('ended');
    const seconds = startedAt ? Math.round((Date.now() - startedAt) / MS_PER_SECOND) : 0;
    await fetch('/api/v1/voice/end', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ seconds, transcript: linesRef.current, opened: openedRef.current }),
    }).catch(() => null);
    void queryClient.invalidateQueries({ queryKey: queryKeys.threadPrefix(user.id) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.threads(user.id) });
  }, [clearSilence, queryClient, startedAt, user.id]);

  // Declared before use through refs so speak/listen/send can call each other.
  const listenRef = useRef<() => void>(() => {});

  const speak = useCallback(
    (text: string, then: 'listen' | 'end' = 'listen') => {
      if (!live.current) return;
      addLine({ role: 'agent', text });
      phase.current = 'speaking';
      recognition.current?.abort();
      setState('speaking');
      const utterance = new SpeechSynthesisUtterance(text);
      const voice = pickVoice();
      if (voice) utterance.voice = voice;
      utterance.rate = 1.03;
      utterance.onend = () => {
        if (!live.current) return;
        if (then === 'end') void end();
        else listenRef.current();
      };
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    },
    [addLine, end],
  );

  const send = useCallback(
    async (text: string) => {
      addLine({ role: 'owner', text });
      phase.current = 'thinking';
      setState('thinking');
      offeredHangUp.current = false;
      try {
        const response = await fetch('/api/v1/voice/turn', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, history: linesRef.current.slice(0, -1) }),
        });
        const body = (await response.json()) as { reply?: string; opened?: Opened[] };
        for (const job of body.opened ?? []) {
          openedRef.current = [...openedRef.current, job];
          setOpened(openedRef.current);
          toast.success('Opened a thread', {
            description: job.title,
            action: job.threadId
              ? { label: 'Open', onClick: () => router.push(`/t/${job.threadId}`) }
              : undefined,
          });
        }
        void queryClient.invalidateQueries({ queryKey: queryKeys.threads(user.id) });
        speak(body.reply ?? 'Sorry, I lost that. Could you say it again?');
      } catch {
        speak("I couldn't reach the server just now. Say it again?");
      }
    },
    [addLine, queryClient, router, speak, user.id],
  );

  const listen = useCallback(() => {
    if (!live.current) return;
    const Recognizer = recognitionClass();
    if (!Recognizer) return;
    phase.current = 'listening';
    setState('listening');
    setInterim('');
    if (mutedRef.current) return;
    const rec = new Recognizer();
    rec.lang = navigator.language || 'en-GB';
    rec.continuous = false;
    rec.interimResults = true;
    let finalText = '';
    rec.onresult = (event) => {
      clearSilence();
      let partial = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (!result) continue;
        if (result.isFinal) finalText += result[0].transcript;
        else partial += result[0].transcript;
      }
      setInterim(partial);
    };
    rec.onerror = () => {};
    rec.onend = () => {
      if (!live.current || phase.current !== 'listening') return;
      const said = finalText.trim();
      if (said) {
        clearSilence();
        void send(said);
      } else if (!mutedRef.current) {
        // Nothing heard: keep listening; the silence timer decides when to speak up.
        try {
          rec.start();
        } catch {}
      }
    };
    recognition.current = rec;
    clearSilence();
    silenceTimer.current = setTimeout(
      () => {
        phase.current = 'speaking';
        rec.abort();
        if (!live.current) return;
        if (offeredHangUp.current) speak(GOODBYE, 'end');
        else {
          offeredHangUp.current = true;
          speak(OFFER_HANG_UP);
        }
      },
      offeredHangUp.current ? SILENCE_END_MS : SILENCE_PROMPT_MS,
    );
    try {
      rec.start();
    } catch {}
  }, [clearSilence, send, speak]);
  listenRef.current = listen;

  const start = useCallback(async () => {
    if (!recognitionClass() || !('speechSynthesis' in window)) {
      setState('unsupported');
      return;
    }
    setState('starting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      for (const track of stream.getTracks()) track.stop();
    } catch {
      setState('idle');
      toast.error('Microphone blocked', {
        description: 'Allow the microphone for this site in your browser, then call again.',
      });
      return;
    }
    live.current = true;
    linesRef.current = [];
    openedRef.current = [];
    offeredHangUp.current = false;
    setLines([]);
    setOpened([]);
    setStartedAt(Date.now());
    speak(`Hi ${user.name.split(' ')[0]}. What can I take off your hands?`);
  }, [speak, user.name]);

  const toggleMute = useCallback(() => {
    mutedRef.current = !mutedRef.current;
    setMuted(mutedRef.current);
    if (mutedRef.current) {
      clearSilence();
      recognition.current?.abort();
    } else if (live.current) {
      listenRef.current();
    }
  }, [clearSilence]);

  useEffect(
    () => () => {
      live.current = false;
      clearSilence();
      recognition.current?.abort();
      if (typeof window !== 'undefined') window.speechSynthesis?.cancel();
    },
    [clearSilence],
  );

  return { state, lines, interim, muted, startedAt, opened, start, end, toggleMute };
}
