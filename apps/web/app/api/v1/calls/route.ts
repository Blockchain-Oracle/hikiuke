import { CALL_MAX_AHEAD_MS, CALL_MIN_LEAD_MS, CALL_TOPIC_MAX_CHARS } from '@hikiuke/core/calls';
import { isLocalDateTime, localToInstant } from '@hikiuke/core/zoned-time';
import { insertScheduledCall } from '@hikiuke/db/queries/calls';
import { getSettings } from '@hikiuke/db/queries/settings';
import { ensureAgentThread } from '@hikiuke/db/queries/threads';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError, readBody, withUser } from '@/lib/api';

const callSchema = z.object({
  /** Local date and time in the owner's zone, YYYY-MM-DDTHH:mm. */
  when: z.string().max(32),
  topic: z.string().trim().min(1).max(CALL_TOPIC_MAX_CHARS),
});

/**
 * A call asked for on a voice call ("call me tomorrow at 3"): proposed as a card in the owner's
 * Hikiuke chat, where they confirm or change the time. Nothing rings until they do.
 */
export const POST = withUser(async ({ userId, request }) => {
  const body = await readBody(request, callSchema);
  if (!body.ok) return body.response;
  if (!isLocalDateTime(body.data.when)) {
    return apiError(400, 'bad_time', 'Give the time as YYYY-MM-DDTHH:mm.');
  }
  const timeZone = (await getSettings(userId))?.timezone ?? 'UTC';
  const at = localToInstant(body.data.when, timeZone);
  const ahead = at.getTime() - Date.now();
  if (ahead < CALL_MIN_LEAD_MS) return apiError(400, 'too_soon', 'That time has already passed.');
  if (ahead > CALL_MAX_AHEAD_MS) {
    return apiError(400, 'too_far', 'That is more than 30 days away.');
  }
  const thread = await ensureAgentThread(userId);
  await insertScheduledCall({
    userId,
    threadId: thread.id,
    runId: null,
    at,
    topic: body.data.topic,
    status: 'proposed',
  });
  const label = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  }).format(at);
  return NextResponse.json({ ok: true, label, threadId: thread.id }, { status: 201 });
});
