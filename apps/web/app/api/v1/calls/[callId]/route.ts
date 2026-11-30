import {
  CALL_MAX_AHEAD_MS,
  CALL_MIN_LEAD_MS,
  normalisePhoneNumber,
  OPEN_CALL_STATUSES,
  PHONE_NUMBER,
} from '@hikiuke/core/calls';
import { QUEUES } from '@hikiuke/core/queues';
import { getScheduledCall, updateScheduledCall } from '@hikiuke/db/queries/calls';
import { getControls } from '@hikiuke/db/queries/controls';
import { getSettings, setPhoneNumber } from '@hikiuke/db/queries/settings';
import { getSender } from '@hikiuke/db/queue';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError, readBody, withUser } from '@/lib/api';
import { isUuid } from '@/lib/server/threads';

const NOT_FOUND = "This call doesn't exist, or it belongs to another account.";

const changeSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('schedule'),
    /** When to ring, as an instant (the card turns the owner's local pick into one). */
    at: z.iso.datetime({ offset: true }),
    /** Typed on the card when the account has no number yet. */
    phoneNumber: z.string().max(32).optional(),
  }),
  z.object({ action: z.literal('cancel') }),
]);

/**
 * The call card's buttons: Confirm (or Change, or Call again) schedules it at a time; Cancel stops
 * it. Each change bumps the call's version, so a dial queued for an older time does nothing.
 */
export const PATCH = withUser<{ callId: string }>(async ({ userId, params, request }) => {
  if (!isUuid(params.callId)) return apiError(404, 'not_found', NOT_FOUND);
  const call = await getScheduledCall(userId, params.callId);
  if (!call) return apiError(404, 'not_found', NOT_FOUND);
  const body = await readBody(request, changeSchema);
  if (!body.ok) return body.response;

  if (body.data.action === 'cancel') {
    if (!OPEN_CALL_STATUSES.includes(call.status)) {
      return apiError(409, 'not_open', 'This call has already happened.');
    }
    await updateScheduledCall(call.id, { status: 'cancelled', bumpVersion: true });
    return NextResponse.json({ status: 'cancelled' });
  }

  if (call.status === 'calling' || call.status === 'done') {
    return apiError(409, 'not_open', 'This call has already happened.');
  }
  if ((await getControls(userId)).stopped) {
    return apiError(409, 'stopped', 'Stop everything is on. Resume first, then schedule the call.');
  }
  const at = new Date(body.data.at);
  const ahead = at.getTime() - Date.now();
  if (ahead < CALL_MIN_LEAD_MS) {
    return apiError(400, 'too_soon', 'Pick a time at least a minute from now.');
  }
  if (ahead > CALL_MAX_AHEAD_MS) {
    return apiError(400, 'too_far', 'Pick a time within the next 30 days.');
  }
  if (body.data.phoneNumber) {
    const number = normalisePhoneNumber(body.data.phoneNumber);
    if (!PHONE_NUMBER.test(number)) {
      return apiError(
        400,
        'bad_number',
        'Type your number with its country code, like +234 803 123 4567.',
      );
    }
    await setPhoneNumber(userId, number);
  } else if (!(await getSettings(userId))?.phoneNumber) {
    return apiError(400, 'no_number', 'Add the number to call you on.');
  }

  const updated = await updateScheduledCall(call.id, {
    status: 'scheduled',
    at,
    outcome: null,
    bumpVersion: true,
  });
  if (!updated) return apiError(404, 'not_found', NOT_FOUND);
  await (await getSender()).send(
    QUEUES.placeCall,
    { callId: updated.id, version: updated.version },
    { startAfter: at },
  );
  return NextResponse.json({ status: 'scheduled', at: at.toISOString() });
});
