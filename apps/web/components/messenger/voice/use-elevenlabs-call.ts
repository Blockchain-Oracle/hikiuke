'use client';

import { useConversation } from '@elevenlabs/react';
import { queryKeys } from '@hikiuke/api-client/keys';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useCallback, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useUser } from '@/components/shell/user-context';
import type { CallLine, CallState } from './use-voice-call';

interface Opened {
  threadId: string | null;
  title: string;
}

const MS_PER_SECOND = 1000;

/**
 * A live speech-to-speech call through ElevenLabs Agents (PLAN M6): ElevenLabs hears and speaks,
 * Claude thinks, and the two tools it can use (open a job, say what's going on) run here in the
 * browser as the signed-in owner. When the call ends, its recording is saved to the call's note.
 */
export function useElevenLabsCall() {
  const user = useUser();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [lines, setLines] = useState<CallLine[]>([]);
  const [opened, setOpened] = useState<Opened[]>([]);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [ended, setEnded] = useState(false);
  const linesRef = useRef<CallLine[]>([]);
  const openedRef = useRef<Opened[]>([]);
  const conversationId = useRef<string | null>(null);
  const startedRef = useRef<number | null>(null);
  const finished = useRef(false);

  const finish = useCallback(async () => {
    if (finished.current) return;
    finished.current = true;
    setEnded(true);
    const seconds = startedRef.current
      ? Math.round((Date.now() - startedRef.current) / MS_PER_SECOND)
      : 0;
    await fetch('/api/v1/voice/end', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        seconds,
        transcript: linesRef.current,
        opened: openedRef.current,
        ...(conversationId.current ? { conversationId: conversationId.current } : {}),
      }),
    }).catch(() => null);
    void queryClient.invalidateQueries({ queryKey: queryKeys.threadPrefix(user.id) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.threads(user.id) });
  }, [queryClient, user.id]);

  const conversation = useConversation({
    clientTools: {
      create_job: async ({ request }: { request: string }) => {
        const response = await fetch('/api/v1/voice/job', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ request }),
        });
        const body = (await response.json().catch(() => null)) as
          | { ok: true; threadId: string | null; title: string }
          | { ok: false; reason: string }
          | null;
        if (!body?.ok)
          return `Couldn't start it: ${body && !body.ok ? body.reason : 'the server did not answer'}.`;
        openedRef.current = [...openedRef.current, { threadId: body.threadId, title: body.title }];
        setOpened(openedRef.current);
        toast.success('Opened a thread', {
          description: body.title,
          action: body.threadId
            ? { label: 'Open', onClick: () => router.push(`/t/${body.threadId}`) }
            : undefined,
        });
        void queryClient.invalidateQueries({ queryKey: queryKeys.threads(user.id) });
        return `Started. Its thread is called "${body.title}".`;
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
      linesRef.current = [
        ...linesRef.current,
        { role: message.role === 'user' ? 'owner' : 'agent', text: message.message },
      ];
      setLines(linesRef.current);
    },
    onDisconnect: () => void finish(),
    onError: (message) => toast.error('The call had a problem', { description: message }),
  });

  const start = useCallback(
    async (token: string, firstName: string) => {
      finished.current = false;
      conversationId.current = null;
      linesRef.current = [];
      openedRef.current = [];
      setLines([]);
      setOpened([]);
      setEnded(false);
      setStartedAt(null);
      await navigator.mediaDevices.getUserMedia({ audio: true });
      conversation.startSession({
        conversationToken: token,
        connectionType: 'webrtc',
        dynamicVariables: { first_name: firstName },
      });
    },
    [conversation],
  );

  const state: CallState = ended
    ? 'ended'
    : conversation.status === 'connected'
      ? conversation.isSpeaking
        ? 'speaking'
        : 'listening'
      : conversation.status === 'connecting'
        ? 'starting'
        : startedAt
          ? 'ended'
          : 'starting';

  return {
    state,
    lines,
    interim: '',
    muted: conversation.isMuted,
    startedAt,
    opened,
    start,
    end: async () => {
      conversation.endSession();
      await finish();
    },
    toggleMute: () => conversation.setMuted(!conversation.isMuted),
  };
}
