import { setTimezone } from '@hikiuke/db/queries/settings';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { readBody, withUser } from '@/lib/api';

const bodySchema = z.object({
  timezone: z.string().refine((tz) => Intl.supportedValuesOf('timeZone').includes(tz), {
    message: 'Unknown timezone',
  }),
});

export const POST = withUser(async ({ userId, request }) => {
  const body = await readBody(request, bodySchema);
  if (!body.ok) return body.response;
  await setTimezone(userId, body.data.timezone);
  return NextResponse.json({ timezone: body.data.timezone });
});
