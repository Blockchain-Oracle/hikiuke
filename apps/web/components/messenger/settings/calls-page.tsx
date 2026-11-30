'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { Check, Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useUser } from '@/components/shell/user-context';
import { Skeleton } from '@/components/ui/skeleton';
import { Group, GroupLabel } from './settings-ui';

interface VoiceOption {
  id: string;
  name: string;
  sound: string;
  accent: string;
  preview: string | null;
}

const SKELETON_ROWS = ['a', 'b', 'c', 'd'];

/**
 * Settings › Calls: the voice Hikiuke speaks with on every call, each with a short sample. The
 * pick is saved to the account and sent with each call, so every device uses it.
 */
export function CallsPage() {
  const user = useUser();
  const queryClient = useQueryClient();
  const key = [user.id, 'settings', 'voice'];
  const { data, isPending } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const response = await fetch('/api/v1/settings/voice');
      if (!response.ok) throw new Error('voices');
      return (await response.json()) as { voice: string; voices: VoiceOption[] };
    },
  });
  const choose = useMutation({
    mutationFn: async (voice: string) => {
      const response = await fetch('/api/v1/settings/voice', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voice }),
      });
      if (!response.ok) throw new Error("Couldn't save the voice. Try again.");
    },
    onMutate: (voice) => {
      queryClient.setQueryData(key, (old: typeof data) => (old ? { ...old, voice } : old));
    },
    onSuccess: (_, voice) => {
      const name = data?.voices.find((v) => v.id === voice)?.name;
      toast.success(`${name ?? 'That voice'} it is`, { description: 'Your next call uses it.' });
    },
    onError: (error) => {
      toast.error(error.message);
      void queryClient.invalidateQueries({ queryKey: key });
    },
  });

  // One sample plays at a time; leaving the page stops it.
  const player = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  useEffect(() => () => player.current?.pause(), []);
  function sample(voice: VoiceOption) {
    player.current?.pause();
    if (playing === voice.id || !voice.preview) {
      setPlaying(null);
      return;
    }
    const audio = new Audio(voice.preview);
    audio.addEventListener('ended', () => setPlaying(null));
    void audio.play().catch(() => setPlaying(null));
    player.current = audio;
    setPlaying(voice.id);
  }

  return (
    <div className="space-y-5">
      <PhoneNumber />
      <div className="space-y-2">
        <GroupLabel>Voice on calls</GroupLabel>
        <Group>
          {isPending
            ? SKELETON_ROWS.map((k) => <Skeleton key={k} className="m-3 h-10 rounded-xl" />)
            : data?.voices.map((voice) => {
                const chosen = data.voice === voice.id;
                return (
                  <div
                    key={voice.id}
                    className="flex items-center gap-3 border-b border-border px-3.5 py-2.5 last:border-0"
                  >
                    <button
                      type="button"
                      onClick={() => sample(voice)}
                      disabled={!voice.preview}
                      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-color)]/15 text-[var(--accent-color)] transition-transform hover:scale-105 disabled:opacity-40"
                      aria-label={
                        playing === voice.id ? `Stop ${voice.name}` : `Hear ${voice.name}`
                      }
                    >
                      {playing === voice.id ? (
                        <Pause className="size-4" />
                      ) : (
                        <Play className="size-4 translate-x-px" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => !chosen && choose.mutate(voice.id)}
                      aria-pressed={chosen}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-medium">{voice.name}</span>
                        <span className="block truncate text-[13px] text-muted-foreground">
                          {voice.sound} · {voice.accent}
                        </span>
                      </span>
                      <Check
                        className={cn(
                          'size-5 shrink-0 text-[var(--accent-color)]',
                          !chosen && 'invisible',
                        )}
                      />
                    </button>
                  </div>
                );
              })}
        </Group>
        <p className="px-3 text-[12.5px] leading-snug text-muted-foreground">
          Voices from ElevenLabs' library that it recommends for live conversations. Tap play to
          hear one, tap its name to use it.
        </p>
      </div>
    </div>
  );
}

/** The owner's own number, for calls they schedule ("call me at 3pm"). Shown masked. */
function PhoneNumber() {
  const user = useUser();
  const queryClient = useQueryClient();
  const key = [user.id, 'settings', 'phone'];
  const { data } = useQuery({
    queryKey: key,
    queryFn: async () =>
      (await (await fetch('/api/v1/settings/phone')).json()) as { phone: string | null },
  });
  const [editing, setEditing] = useState(false);
  const [number, setNumber] = useState('');
  const save = useMutation({
    mutationFn: async (method: 'PUT' | 'DELETE') => {
      const response = await fetch('/api/v1/settings/phone', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: method === 'PUT' ? JSON.stringify({ phoneNumber: number }) : undefined,
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error?.message ?? "Couldn't save the number.");
      return body as { phone: string | null };
    },
    onSuccess: (body) => {
      queryClient.setQueryData(key, body);
      setEditing(false);
      setNumber('');
    },
    onError: (error) => toast.error(error.message),
  });
  const showInput = editing || data?.phone === null;

  return (
    <div className="space-y-2">
      <GroupLabel>Your number</GroupLabel>
      <Group>
        <div className="flex items-center gap-2 px-3.5 py-3">
          {showInput ? (
            <>
              <input
                type="tel"
                value={number}
                onChange={(e) => setNumber(e.target.value)}
                placeholder="+234 803 123 4567"
                className="h-9 min-w-0 flex-1 rounded-xl bg-foreground/[0.06] px-3 text-[15px] outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-[var(--accent-color)]/50"
                aria-label="Your phone number"
              />
              <button
                type="button"
                onClick={() => save.mutate('PUT')}
                disabled={number.trim().length < 8 || save.isPending}
                className="rounded-full bg-[var(--accent-color)] px-4 py-1.5 text-[13.5px] font-semibold text-white disabled:opacity-50"
              >
                Save
              </button>
            </>
          ) : (
            <>
              <span className="flex-1 font-mono text-[15px]">{data?.phone ?? '…'}</span>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="rounded-full px-3 py-1.5 text-[13.5px] font-semibold text-[var(--accent-color)] hover:bg-foreground/[0.06]"
              >
                Change
              </button>
              <button
                type="button"
                onClick={() => save.mutate('DELETE')}
                className="rounded-full px-3 py-1.5 text-[13.5px] font-semibold text-failed hover:bg-failed/10"
              >
                Remove
              </button>
            </>
          )}
        </div>
      </Group>
      <p className="px-3 text-[12.5px] leading-snug text-muted-foreground">
        Say "call me at 3pm tomorrow about the trip" and Hikiuke rings this number then, after you
        confirm the time. It never calls anyone else.
      </p>
    </div>
  );
}
