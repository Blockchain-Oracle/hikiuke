import { lookAtScreen } from '@hikiuke/agent/vision/look-at-screen';
import { getControls } from '@hikiuke/db/queries/controls';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError, readBody, withUser } from '@/lib/api';

/** A screen picture is downscaled in the browser; this is far above a 1280-wide JPEG. */
const PICTURE_MAX_BYTES = 3 * 1024 * 1024;
const QUESTION_MAX_CHARS = 500;
const DATA_URL = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/;

/**
 * The voice agent's look_at_screen tool (run in the browser while the owner shares a screen):
 * one still picture, sent only when the owner asks, read by Claude, answered in a few sentences.
 */
export const POST = withUser(async ({ userId, request }) => {
  const body = await readBody(
    request,
    z.object({
      picture: z.string().regex(DATA_URL, 'Send a JPEG, PNG or WebP data URL'),
      question: z.string().trim().min(1).max(QUESTION_MAX_CHARS),
    }),
  );
  if (!body.ok) return body.response;
  if ((await getControls(userId)).stopped) {
    return apiError(409, 'stopped_everything', 'Everything is stopped. Resume first.');
  }
  const [, mediaType, base64] = DATA_URL.exec(body.data.picture) ?? [];
  const bytes = Buffer.from(base64 ?? '', 'base64');
  if (bytes.length === 0 || bytes.length > PICTURE_MAX_BYTES) {
    return apiError(413, 'too_big', 'That picture is too big to look at.');
  }
  const look = await lookAtScreen(
    { bytes: new Uint8Array(bytes), mediaType: mediaType ?? 'image/jpeg' },
    body.data.question,
  );
  return NextResponse.json({ ok: true, answer: look.answer });
});
