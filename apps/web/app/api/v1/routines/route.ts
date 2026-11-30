import {
  dailyCron,
  describeTrigger,
  paperWatchInstruction,
  ROUTINE_TEMPLATE_INFO,
} from '@hikiuke/core/routines';
import { getActiveConnection } from '@hikiuke/db/queries/connections';
import {
  getRoutineByTemplate,
  insertRoutine,
  listRoutines,
  routineRunStats,
} from '@hikiuke/db/queries/routines';
import { getSettings } from '@hikiuke/db/queries/settings';
import { getSender, scheduleRoutine } from '@hikiuke/db/queue';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError, readBody, withUser } from '@/lib/api';

export const GET = withUser(async ({ userId }) => {
  const [rows, stats] = await Promise.all([listRoutines(userId), routineRunStats(userId)]);
  const byRoutine = new Map(stats.map((s) => [s.routineId, s]));
  return NextResponse.json({
    routines: rows.map((r) => ({
      id: r.id,
      template: r.template,
      name: r.name,
      trigger: describeTrigger(r.trigger),
      status: r.status,
      runs: byRoutine.get(r.id)?.runs ?? 0,
      lastRunAt: byRoutine.get(r.id)?.lastRunAt ?? null,
      createdAt: r.createdAt,
    })),
  });
});

const TIME = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');
const TOPIC_MAX_CHARS = 120;

const createSchema = z.discriminatedUnion('template', [
  z.object({ template: z.literal('daily_digest'), time: TIME }),
  z.object({ template: z.literal('follow_ups'), time: TIME }),
  z.object({
    template: z.literal('paper_watch'),
    time: TIME,
    topic: z.string().trim().min(3).max(TOPIC_MAX_CHARS),
  }),
]);

/** Add a scheduled routine (daily digest, chase replies, paper watch). Look after new mail lives at /routines/inbox. */
export const POST = withUser(async ({ userId, request }) => {
  const body = await readBody(request, createSchema);
  if (!body.ok) return body.response;
  const timezone = (await getSettings(userId))?.timezone ?? 'UTC';
  if (body.data.template === 'paper_watch') {
    // One per topic; needs no account: arXiv and OpenAlex are open.
    const cron = dailyCron(body.data.time);
    const routine = await insertRoutine({
      userId,
      template: 'paper_watch',
      name: `Papers: ${body.data.topic}`,
      instruction: paperWatchInstruction(body.data.topic),
      trigger: { kind: 'schedule', cron, time: body.data.time, timezone },
      authority: {},
    });
    if (!routine) return apiError(500, 'not_created', 'Could not add the routine.');
    await scheduleRoutine(await getSender(), routine.id, cron, timezone);
    return NextResponse.json({ id: routine.id }, { status: 201 });
  }
  const template = body.data.template;
  const info = ROUTINE_TEMPLATE_INFO[template];
  if (await getRoutineByTemplate(userId, template)) {
    return apiError(
      409,
      'exists',
      `You already have ${info.name}. Change its time by removing and adding it again.`,
    );
  }
  if (!(await getActiveConnection(userId, 'gmail')))
    return apiError(409, 'not_connected:gmail', 'Connect Gmail first.');
  const cron = dailyCron(body.data.time);
  const routine = await insertRoutine({
    userId,
    template,
    name: info.name,
    instruction: info.instruction,
    trigger: { kind: 'schedule', cron, time: body.data.time, timezone },
    authority: {},
  });
  if (!routine) return apiError(500, 'not_created', 'Could not add the routine.');
  await scheduleRoutine(await getSender(), routine.id, cron, timezone);
  return NextResponse.json({ id: routine.id }, { status: 201 });
});
