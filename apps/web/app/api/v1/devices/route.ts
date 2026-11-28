import { removeDevice, upsertWebPushDevice } from '@hikiuke/db/queries/devices';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { readBody, withUser } from '@/lib/api';

const LABEL_MAX_CHARS = 120;

const subscriptionSchema = z.object({
  endpoint: z.url(),
  keys: z.object({ p256dh: z.string().min(10), auth: z.string().min(8) }),
  label: z.string().max(LABEL_MAX_CHARS).optional(),
});

/** This browser wants alerts: store its push subscription for the signed-in owner. */
export const POST = withUser(async ({ userId, request }) => {
  const body = await readBody(request, subscriptionSchema);
  if (!body.ok) return body.response;
  await upsertWebPushDevice(userId, body.data.endpoint, body.data.keys, body.data.label ?? null);
  return NextResponse.json({ ok: true });
});

export const DELETE = withUser(async ({ userId, request }) => {
  const body = await readBody(request, z.object({ endpoint: z.url() }));
  if (!body.ok) return body.response;
  await removeDevice(userId, body.data.endpoint);
  return NextResponse.json({ ok: true });
});
