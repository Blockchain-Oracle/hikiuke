import { instantToLocal, localToInstant } from '@hikiuke/core/zoned-time';
import { getActiveConnection } from '@hikiuke/db/queries/connections';
import { listRoutines } from '@hikiuke/db/queries/routines';
import { getSettings } from '@hikiuke/db/queries/settings';
import { filedSince, recentOutcomes } from '@hikiuke/db/queries/today';
import { listEvents } from '@hikiuke/integrations/calendar';
import { NextResponse } from 'next/server';
import { withUser } from '@/lib/api';

const HOURS_AWAY = 24;
const MS_PER_HOUR = 3_600_000;

/** The owner's day (messenger.md §6): calendar, scheduled routine runs, outcomes, filed mail. */
export const GET = withUser(async ({ userId }) => {
  const settings = await getSettings(userId);
  const timeZone = settings?.timezone ?? 'UTC';
  const now = new Date();
  const today = instantToLocal(now, timeZone).slice(0, 10);
  const dayStart = localToInstant(`${today}T00:00`, timeZone);
  const dayEnd = localToInstant(`${today}T23:59`, timeZone);
  const since = new Date(now.getTime() - HOURS_AWAY * MS_PER_HOUR);

  const calendar = await getActiveConnection(userId, 'googlecalendar');
  const [events, routines, outcomes, filed] = await Promise.all([
    calendar
      ? listEvents(
          { userId, connectedAccountId: calendar.externalId },
          { from: dayStart, to: dayEnd, timeZone },
        )
          .then((list) => ({ ok: true as const, list }))
          .catch(() => ({ ok: false as const, list: [] }))
      : Promise.resolve(null),
    listRoutines(userId),
    recentOutcomes(userId, since),
    filedSince(userId, since),
  ]);

  const schedule = routines
    .filter(
      (r) => r.status === 'active' && r.nextRunAt && r.nextRunAt <= dayEnd && r.nextRunAt >= now,
    )
    .map((r) => ({ id: r.id, name: r.name, at: r.nextRunAt?.toISOString() ?? '' }));
  const watching = routines
    .filter(
      (r) => r.status === 'active' && r.trigger.kind !== 'schedule' && r.trigger.kind !== 'once',
    )
    .map((r) => ({ id: r.id, name: r.name }));

  return NextResponse.json({
    timeZone,
    calendar:
      events === null
        ? { connected: false, ok: true, events: [] }
        : {
            connected: true,
            ok: events.ok,
            events: events.list.map((e) => ({
              id: e.id,
              title: e.title,
              start: e.start,
              end: e.end,
              link: e.link,
              allDay: !e.start.includes('T'),
            })),
          },
    schedule,
    watching,
    outcomes: {
      counts: Object.fromEntries(outcomes.counts.map((c) => [c.status, c.count])),
      done: outcomes.done.map((d) => ({ ...d, endedAt: d.endedAt?.toISOString() ?? null })),
    },
    filed: Object.fromEntries(filed.map((f) => [f.category, f.count])),
  });
});
