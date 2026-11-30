'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useUser } from '@/components/shell/user-context';
import {
  type CallEngineHandle,
  type CallEntry,
  type CallJob,
  type CallSnapshot,
  type CallState,
  type CallSummary,
  jobsOf,
  linesOf,
} from './call-types';

/**
 * The keyless fallback call (PLAN M6), used when the server has no ElevenLabs key: the browser
 * hears you (Web Speech), the server's agent answers (/api/v1/voice/turn), and the browser speaks
 * the answer. After a silence it offers to hang up; after another, it says goodbye and ends.
 */

const SILENCE_PROMPT_MS = 9_000;
const SILENCE_END_MS = 7_000;
const OFFER_HANG_UP = "I can hang up now if there's nothing else.";
const GOODBYE = "Okay, I'll carry on with it. Talk soon.";
const SPEECH_RATE = 1.03;
const MS_PER_SECOND = 1000;
const PREFERRED_VOICES = [
  /samantha/i,
  /google uk english female/i,
  /aria/i,
  /natural/i,
  /premium/i,
];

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

export function recognitionClass(): (new () => Recognition) | null {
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

interface EngineProps {
  muted: boolean;
  onSnapshot: (snapshot: CallSnapshot) => void;
  onJob: (job: CallJob) => void;
  onEnded: (summary: CallSummary) => void;
  register: (handle: CallEngineHandle | null) => void;
}

export function BrowserEngine({ muted, onSnapshot, onJob, onEnded, register }: EngineProps) {
  const user = useUser();
  const [state, setState] = useState<CallState>('starting');
  const [entries, setEntries] = useState<CallEntry[]>([]);
  const [interim, setInterim] = useState('');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const recognition = useRef<Recognition | null>(null);
  const silenceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const offeredHangUp = useRef(false);
  const live = useRef(false);
  const entriesRef = useRef<CallEntry[]>([]);
  const mutedRef = useRef(muted);
  const startedRef = useRef<number | null>(null);
  const began = useRef(false);
  /** What the call is doing right now; recognition restarts only while it is listening. */
  const phase = useRef<CallState>('starting');
  const listenRef = useRef<() => void>(() => {});

  const add = useCallback((entry: CallEntry) => {
    entriesRef.current = [...entriesRef.current, entry];
    setEntries(entriesRef.current);
  }, []);

  const clearSilence = useCallback(() => {
    if (silenceTimer.current) clearTimeout(silenceTimer.current);
    silenceTimer.current = null;
  }, []);

  const end = useCallback(() => {
    if (!live.current) return;
    live.current = false;
    phase.current = 'ended';
    clearSilence();
    recognition.current?.abort();
    window.speechSynthesis.cancel();
    setState('ended');
    onEnded({
      seconds: startedRef.current
        ? Math.round((Date.now() - startedRef.current) / MS_PER_SECOND)
        : 0,
      lines: linesOf(entriesRef.current),
      jobs: jobsOf(entriesRef.current),
      conversationId: null,
    });
  }, [clearSilence, onEnded]);

  const speak = useCallback(
    (text: string, then: 'listen' | 'end' = 'listen') => {
      if (!live.current) return;
      add({ kind: 'line', line: { role: 'agent', text } });
      phase.current = 'speaking';
      recognition.current?.abort();
      setState('speaking');
      const utterance = new SpeechSynthesisUtterance(text);
      const voice = pickVoice();
      if (voice) utterance.voice = voice;
      utterance.rate = SPEECH_RATE;
      utterance.onend = () => {
        if (!live.current) return;
        if (then === 'end') end();
        else listenRef.current();
      };
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    },
    [add, end],
  );

  const send = useCallback(
    async (text: string) => {
      add({ kind: 'line', line: { role: 'owner', text } });
      phase.current = 'thinking';
      setState('thinking');
      offeredHangUp.current = false;
      try {
        const response = await fetch('/api/v1/voice/turn', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, history: linesOf(entriesRef.current).slice(0, -1) }),
        });
        const body = (await response.json()) as { reply?: string; opened?: CallJob[] };
        for (const job of body.opened ?? []) {
          add({ kind: 'job', job });
          onJob(job);
        }
        speak(body.reply ?? 'Sorry, I lost that. Could you say it again?');
      } catch {
        speak("I couldn't reach the app just now. Say it again?");
      }
    },
    [add, onJob, speak],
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

  // Muting stops listening (and the silence timer); unmuting listens again.
  useEffect(() => {
    mutedRef.current = muted;
    if (!live.current) return;
    if (muted) {
      clearSilence();
      recognition.current?.abort();
    } else if (phase.current === 'listening') {
      listenRef.current();
    }
  }, [clearSilence, muted]);

  useEffect(() => {
    if (began.current) return;
    began.current = true;
    if (!recognitionClass() || !('speechSynthesis' in window)) {
      setState('unsupported');
      return;
    }
    void (async () => {
      try {
        const probe = await navigator.mediaDevices.getUserMedia({ audio: true });
        for (const track of probe.getTracks()) track.stop();
      } catch {
        setFailure('Microphone blocked. Allow it for this site in your browser, then call again.');
        setState('failed');
        return;
      }
      live.current = true;
      startedRef.current = Date.now();
      setStartedAt(startedRef.current);
      speak(`Hi ${user.name.split(' ')[0]}. What can I take off your hands?`);
    })();
  }, [speak, user.name]);

  useEffect(
    () => () => {
      live.current = false;
      clearSilence();
      recognition.current?.abort();
      window.speechSynthesis?.cancel();
    },
    [clearSilence],
  );

  const handle = useMemo<CallEngineHandle>(
    () => ({
      hangUp: () => {
        if (live.current) end();
        else onEnded({ seconds: 0, lines: [], jobs: [], conversationId: null });
      },
      // The browser's speech APIs expose no loudness; the window shows the state instead.
      levels: () => ({ input: 0, output: 0 }),
    }),
    [end, onEnded],
  );

  useEffect(() => {
    register(handle);
    return () => register(null);
  }, [handle, register]);

  useEffect(() => {
    onSnapshot({ state: failure ? 'failed' : state, entries, interim, startedAt, failure });
  }, [entries, failure, interim, onSnapshot, startedAt, state]);

  return null;
}
