import { NextResponse } from 'next/server';
import { z } from 'zod';
import { readBody, withUser } from '@/lib/api';
import { createVoiceJob } from '@/lib/server/voice-jobs';

const REQUEST_MAX_CHARS = 2_000;
const TITLE_MAX_CHARS = 80;

/** The voice agent's create_job tool (run in the browser, authenticated as the owner). */
export const POST = withUser(async ({ userId, request }) => {
  const body = await readBody(
    request,
    z.object({
      request: z.string().trim().min(3).max(REQUEST_MAX_CHARS),
      /** A few words naming the job; the thread is called this. */
      title: z.string().trim().min(2).max(TITLE_MAX_CHARS).optional(),
    }),
  );
  if (!body.ok) return body.response;
  return NextResponse.json(await createVoiceJob(userId, body.data.request, body.data.title));
});
