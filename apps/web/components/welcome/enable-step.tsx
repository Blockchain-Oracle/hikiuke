'use client';

import { ApiRequestError } from '@hikiuke/api-client/client';
import { ROUTINE_TEMPLATE_INFO } from '@hikiuke/core/routines';
import { Check, LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/web-api';
import type { PickId, RoutinePick } from './welcome-picks';

const DIGEST_TIMES = ['06:00', '07:00', '07:30', '08:00', '08:30', '09:00', '10:00'] as const;
const DEFAULT_DIGEST_TIME = '08:00';

type RowState =
  | { kind: 'idle' }
  | { kind: 'working' }
  | { kind: 'on' }
  | { kind: 'failed'; message: string };

const ROW: Record<RoutinePick, { name: string; when: (time: string) => string }> = {
  inbox: {
    name: ROUTINE_TEMPLATE_INFO.inbox_assistant.name,
    when: () => 'Each new email, as it arrives',
  },
  digest: {
    name: ROUTINE_TEMPLATE_INFO.daily_digest.name,
    when: (time) => `Every day at ${time}, your time`,
  },
};

async function turnOn(pick: RoutinePick, time: string): Promise<void> {
  if (pick === 'inbox') {
    await api.setInboxRoutine(true);
    return;
  }
  try {
    await api.addDailyDigest(time);
  } catch (error) {
    // Already there from an earlier visit: that's what was asked for.
    if (error instanceof ApiRequestError && error.code === 'exists') return;
    throw error;
  }
}

/** Turn the picked routines on. Each row shows its own outcome, so one failure doesn't hide the rest. */
export function EnableStep({
  picks,
  alreadyOn,
  onDone,
}: {
  picks: readonly PickId[];
  alreadyOn: Record<RoutinePick, boolean>;
  onDone: () => void;
}) {
  const routinePicks = picks.filter((p): p is RoutinePick => p === 'inbox' || p === 'digest');
  const [time, setTime] = useState(DEFAULT_DIGEST_TIME);
  const [rows, setRows] = useState<Record<RoutinePick, RowState>>({
    inbox: alreadyOn.inbox ? { kind: 'on' } : { kind: 'idle' },
    digest: alreadyOn.digest ? { kind: 'on' } : { kind: 'idle' },
  });
  const working = routinePicks.some((p) => rows[p].kind === 'working');
  const allOn = routinePicks.every((p) => rows[p].kind === 'on');

  async function turnAllOn() {
    let failed = false;
    for (const pick of routinePicks) {
      if (rows[pick].kind === 'on') continue;
      setRows((current) => ({ ...current, [pick]: { kind: 'working' } }));
      try {
        await turnOn(pick, time);
        setRows((current) => ({ ...current, [pick]: { kind: 'on' } }));
      } catch (error) {
        failed = true;
        const message = error instanceof Error ? error.message : 'Try again.';
        setRows((current) => ({ ...current, [pick]: { kind: 'failed', message } }));
      }
    }
    if (!failed) onDone();
  }

  return (
    <div className="space-y-4">
      <ul className="divide-y divide-border rounded-xl border border-border bg-card">
        {routinePicks.map((pick) => {
          const row = rows[pick];
          return (
            <li key={pick} className="flex items-center gap-3 px-4 py-3.5">
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-medium">{ROW[pick].name}</p>
                <p className="text-[12.5px] text-muted-foreground">{ROW[pick].when(time)}</p>
                {row.kind === 'failed' && (
                  <p className="mt-1 text-[12.5px] text-failed">{row.message}</p>
                )}
              </div>
              {pick === 'digest' && row.kind !== 'on' && (
                <select
                  aria-label="Time for the daily digest"
                  value={time}
                  disabled={working}
                  onChange={(event) => setTime(event.target.value)}
                  className="h-8 rounded-md border border-border bg-background px-2 font-mono text-[12.5px]"
                >
                  {DIGEST_TIMES.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              )}
              {row.kind === 'working' && (
                <LoaderCircle className="size-4 animate-spin text-muted-foreground" />
              )}
              {row.kind === 'on' && (
                <span className="flex items-center gap-1 text-[12.5px] text-done">
                  <Check className="size-3.5" /> On
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <Button className="w-full" size="lg" disabled={working} onClick={allOn ? onDone : turnAllOn}>
        {working ? 'Turning on…' : allOn ? 'Continue' : 'Turn them on'}
      </Button>
    </div>
  );
}
