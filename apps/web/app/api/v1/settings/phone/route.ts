import { maskPhoneNumber, normalisePhoneNumber, PHONE_NUMBER } from '@hikiuke/core/calls';
import { getSettings, setPhoneNumber } from '@hikiuke/db/queries/settings';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError, readBody, withUser } from '@/lib/api';

const masked = (number: string | null | undefined) => (number ? maskPhoneNumber(number) : null);

/** The owner's own number for calls they schedule, shown masked. */
export const GET = withUser(async ({ userId }) => {
  return NextResponse.json({ phone: masked((await getSettings(userId))?.phoneNumber) });
});

export const PUT = withUser(async ({ userId, request }) => {
  const body = await readBody(request, z.object({ phoneNumber: z.string().max(32) }));
  if (!body.ok) return body.response;
  const number = normalisePhoneNumber(body.data.phoneNumber);
  if (!PHONE_NUMBER.test(number)) {
    return apiError(
      400,
      'bad_number',
      'Type your number with its country code, like +234 803 123 4567.',
    );
  }
  await setPhoneNumber(userId, number);
  return NextResponse.json({ phone: masked(number) });
});

export const DELETE = withUser(async ({ userId }) => {
  await setPhoneNumber(userId, null);
  return NextResponse.json({ phone: null });
});
