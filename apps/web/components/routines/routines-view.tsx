'use client';

import { queryKeys } from '@hikiuke/api-client/keys';
import { ROUTINE_TEMPLATE_INFO } from '@hikiuke/core/routines';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, CalendarClock, Inbox, Play, Repeat, Reply, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/page/empty-state';
import { Section } from '@/components/page/section';
import { useUser } from '@/components/shell/user-context';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { timeAgo } from '@/lib/format';
import { api } from '@/lib/web-api';

const DIGEST_DEFAULT_TIME = '08:00';
const FOLLOW_UPS_DEFAULT_TIME = '09:00';
const TEMPLATE_ICON = {
  inbox_assistant: Inbox,
  daily_digest: CalendarClock,
  paper_watch: BookOpen,
  follow_ups: Reply,
} as const;
const PAPER_WATCH_DEFAULT_TIME = '08:00';

/**
 * Routines: the standing jobs that wake the agent while you're away. Each shows what triggers it,
 * when it last ran, and lets you pause, run, or remove it. Templates add new ones in one step.
 */
export function RoutinesView() {
  const user = useUser();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [digestTime, setDigestTime] = useState(DIGEST_DEFAULT_TIME);
  const [followUpsTime, setFollowUpsTime] = useState(FOLLOW_UPS_DEFAULT_TIME);
  const { data } = useQuery({ queryKey: queryKeys.routines(user.id), queryFn: api.routines });
  const { data: connections } = useQuery({
    queryKey: queryKeys.connections(user.id),
    queryFn: api.connections,
  });
  const gmailConnected = (connections?.connections ?? []).some(
    (c) => c.provider === 'gmail' && c.status === 'active',
  );
  const routines = data?.routines ?? [];
  const has = (template: string) => routines.some((r) => r.template === template);

  const refresh = () => queryClient.invalidateQueries({ queryKey: queryKeys.routines(user.id) });
  const onError = (error: Error) => toast.error("That didn't work", { description: error.message });

  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'active' | 'paused' }) =>
      api.setRoutineStatus(id, status),
    onSuccess: (_, { status }) => toast(status === 'active' ? 'Routine on' : 'Routine paused'),
    onError,
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.deleteRoutine(id),
    onSuccess: () =>
      toast('Routine removed', {
        description: 'Its trigger is gone too. Past runs stay in Activity.',
      }),
    onError,
    onSettled: refresh,
  });
  const runNow = useMutation({
    mutationFn: (id: string) => api.runRoutineNow(id),
    onSuccess: (result) => router.push(`/runs/${result.run.id}`),
    onError,
  });
  const addInbox = useMutation({
    mutationFn: () => api.setInboxRoutine(true),
    onSuccess: () =>
      toast.success('Looking after new mail', { description: 'Replies always ask you first.' }),
    onError,
    onSettled: refresh,
  });
  const [paperTopic, setPaperTopic] = useState('');
  const [paperTime, setPaperTime] = useState(PAPER_WATCH_DEFAULT_TIME);
  const addPaperWatch = useMutation({
    mutationFn: () => api.addPaperWatch(paperTopic.trim(), paperTime),
    onSuccess: () => {
      toast.success('Watching new papers', {
        description: `On "${paperTopic.trim()}", every day at ${paperTime}. New papers land in its channel.`,
      });
      setPaperTopic('');
    },
    onError,
    onSettled: refresh,
  });
  const addDigest = useMutation({
    mutationFn: () => api.addDailyDigest(digestTime),
    onSuccess: () =>
      toast.success('Daily digest added', {
        description: `Every day at ${digestTime}, your time.`,
      }),
    onError,
    onSettled: refresh,
  });

  const addFollowUps = useMutation({
    mutationFn: () => api.addFollowUps(followUpsTime),
    onSuccess: () =>
      toast.success('Chase replies added', {
        description: `Every day at ${followUpsTime}, your time. Each follow-up waits for your OK.`,
      }),
    onError,
    onSettled: refresh,
  });

  return (
    <div className="space-y-10">
      <Section title="Your routines" count={routines.length}>
        {routines.length === 0 ? (
          <EmptyState
            icon={Repeat}
            title="No routines yet"
            body="A routine is a job that runs by itself: when new mail arrives, or every morning. Add one below."
          />
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {routines.map((routine) => {
              const Icon = TEMPLATE_ICON[routine.template as keyof typeof TEMPLATE_ICON] ?? Repeat;
              const active = routine.status === 'active';
              return (
                <li
                  key={routine.id}
                  className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background">
                      <Icon className="size-4 text-muted-foreground" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[14px] font-medium">
                        {routine.name}
                        {!active && (
                          <span className="ml-2 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                            Paused
                          </span>
                        )}
                      </p>
                      <p className="text-[13px] text-muted-foreground">{routine.trigger}</p>
                      <p className="mt-0.5 text-[12px] text-text-3">
                        {routine.lastRunAt ? (
                          <>
                            Last ran {timeAgo(routine.lastRunAt)} · {routine.runs}{' '}
                            {routine.runs === 1 ? 'run' : 'runs'} ·{' '}
                            <Link href="/activity" className="hover:text-foreground">
                              See in Activity
                            </Link>
                          </>
                        ) : (
                          'Hasn’t run yet'
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 sm:pl-3">
                    {routine.template === 'daily_digest' && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={runNow.isPending}
                        onClick={() => runNow.mutate(routine.id)}
                      >
                        <Play data-icon="inline-start" />
                        Run now
                      </Button>
                    )}
                    <Switch
                      aria-label={active ? `Pause ${routine.name}` : `Turn on ${routine.name}`}
                      checked={active}
                      disabled={setStatus.isPending}
                      onCheckedChange={(checked) =>
                        setStatus.mutate({ id: routine.id, status: checked ? 'active' : 'paused' })
                      }
                    />
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove ${routine.name}`}
                      disabled={remove.isPending}
                      onClick={() => remove.mutate(routine.id)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section title="Add a routine">
        <div className="grid gap-3 md:grid-cols-2">
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
            <Inbox className="size-4 text-muted-foreground" />
            <div className="space-y-1">
              <p className="text-[14px] font-medium">
                {ROUTINE_TEMPLATE_INFO.inbox_assistant.name}
              </p>
              <p className="text-[13px] text-muted-foreground">
                {ROUTINE_TEMPLATE_INFO.inbox_assistant.description}
              </p>
            </div>
            <div className="mt-auto">
              {has('inbox_assistant') ? (
                <span className="text-[12px] text-text-3">Already on</span>
              ) : gmailConnected ? (
                <Button size="sm" disabled={addInbox.isPending} onClick={() => addInbox.mutate()}>
                  Turn it on
                </Button>
              ) : (
                <Button asChild variant="outline" size="sm">
                  <Link href="/connections">Connect Gmail first</Link>
                </Button>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
            <CalendarClock className="size-4 text-muted-foreground" />
            <div className="space-y-1">
              <p className="text-[14px] font-medium">{ROUTINE_TEMPLATE_INFO.daily_digest.name}</p>
              <p className="text-[13px] text-muted-foreground">
                {ROUTINE_TEMPLATE_INFO.daily_digest.description}
              </p>
            </div>
            <div className="mt-auto">
              {has('daily_digest') ? (
                <span className="text-[12px] text-text-3">Already on</span>
              ) : gmailConnected ? (
                <div className="flex items-center gap-2">
                  <label htmlFor="digest-time" className="text-[13px] text-muted-foreground">
                    Every day at
                  </label>
                  <input
                    id="digest-time"
                    type="time"
                    value={digestTime}
                    onChange={(event) => setDigestTime(event.target.value)}
                    className="h-8 rounded-md border border-border bg-background px-2 font-mono text-[13px] outline-none focus:border-edge-strong"
                  />
                  <Button
                    size="sm"
                    disabled={addDigest.isPending || !digestTime}
                    onClick={() => addDigest.mutate()}
                  >
                    Add
                  </Button>
                </div>
              ) : (
                <Button asChild variant="outline" size="sm">
                  <Link href="/connections">Connect Gmail first</Link>
                </Button>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
            <Reply className="size-4 text-muted-foreground" />
            <div className="space-y-1">
              <p className="text-[14px] font-medium">{ROUTINE_TEMPLATE_INFO.follow_ups.name}</p>
              <p className="text-[13px] text-muted-foreground">
                {ROUTINE_TEMPLATE_INFO.follow_ups.description}
              </p>
            </div>
            <div className="mt-auto">
              {has('follow_ups') ? (
                <span className="text-[12px] text-text-3">Already on</span>
              ) : gmailConnected ? (
                <div className="flex items-center gap-2">
                  <label htmlFor="follow-ups-time" className="text-[13px] text-muted-foreground">
                    Every day at
                  </label>
                  <input
                    id="follow-ups-time"
                    type="time"
                    value={followUpsTime}
                    onChange={(event) => setFollowUpsTime(event.target.value)}
                    className="h-8 rounded-md border border-border bg-background px-2 font-mono text-[13px] outline-none focus:border-edge-strong"
                  />
                  <Button
                    size="sm"
                    disabled={addFollowUps.isPending || !followUpsTime}
                    onClick={() => addFollowUps.mutate()}
                  >
                    Add
                  </Button>
                </div>
              ) : (
                <Button asChild variant="outline" size="sm">
                  <Link href="/connections">Connect Gmail first</Link>
                </Button>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
            <BookOpen className="size-4 text-muted-foreground" />
            <div className="space-y-1">
              <p className="text-[14px] font-medium">{ROUTINE_TEMPLATE_INFO.paper_watch.name}</p>
              <p className="text-[13px] text-muted-foreground">
                {ROUTINE_TEMPLATE_INFO.paper_watch.description}
              </p>
            </div>
            <form
              className="mt-auto space-y-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (paperTopic.trim().length >= 3) addPaperWatch.mutate();
              }}
            >
              <input
                value={paperTopic}
                onChange={(event) => setPaperTopic(event.target.value)}
                placeholder="A topic, e.g. prompt injection defences"
                aria-label="Topic to watch"
                className="h-9 w-full rounded-md border border-border bg-background px-2.5 text-[13.5px] outline-none focus:border-edge-strong"
              />
              <div className="flex items-center gap-2">
                <label htmlFor="paper-time" className="text-[13px] text-muted-foreground">
                  Every day at
                </label>
                <input
                  id="paper-time"
                  type="time"
                  value={paperTime}
                  onChange={(event) => setPaperTime(event.target.value)}
                  className="h-8 rounded-md border border-border bg-background px-2 font-mono text-[13px] outline-none focus:border-edge-strong"
                />
                <Button
                  size="sm"
                  type="submit"
                  disabled={addPaperWatch.isPending || paperTopic.trim().length < 3}
                >
                  Watch
                </Button>
              </div>
            </form>
          </div>
        </div>
      </Section>
    </div>
  );
}
