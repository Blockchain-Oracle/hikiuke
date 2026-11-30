import { NextResponse } from 'next/server';
import { z } from 'zod';
import { readBody, withUser } from '@/lib/api';
import { createVoiceRoutine } from '@/lib/server/voice-jobs';

const REQUEST_MAX_CHARS = 2_000;
const TITLE_MAX_CHARS = 80;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The voice agent's schedule_job tool (run in the browser, authenticated as the owner). */
export const POST = withUser(async ({ userId, request }) => {
  const body = await readBody(
    request,
    z.object({
      request: z.string().trim().min(3).max(REQUEST_MAX_CHARS),
      title: z.string().trim().min(2).max(TITLE_MAX_CHARS),
      /** 24-hour HH:MM in the owner's time zone. */
      time: z.string().regex(TIME, 'Use HH:MM'),
    }),
  );
  if (!body.ok) return body.response;
  return NextResponse.json(await createVoiceRoutine(userId, body.data));
});
