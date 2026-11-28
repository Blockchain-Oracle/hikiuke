import {
  addAllowedRecipient,
  listAllowedRecipients,
  removeAllowedRecipient,
} from '@hikiuke/db/queries/owner';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { readBody, withUser } from '@/lib/api';

/** An address (dana@example.com) or a whole domain (@example.com). */
const addressSchema = z.object({
  address: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^([^\s@]+@[^\s@]+\.[^\s@]+|@[^\s@]+\.[^\s@]+)$/, 'Use an email address or @domain.com'),
});

export const GET = withUser(async ({ userId }) =>
  NextResponse.json({ addresses: await listAllowedRecipients(userId) }),
);

export const POST = withUser(async ({ userId, request }) => {
  const body = await readBody(request, addressSchema);
  if (!body.ok) return body.response;
  await addAllowedRecipient(userId, body.data.address);
  return NextResponse.json({ addresses: await listAllowedRecipients(userId) });
});

export const DELETE = withUser(async ({ userId, request }) => {
  const body = await readBody(request, addressSchema);
  if (!body.ok) return body.response;
  await removeAllowedRecipient(userId, body.data.address);
  return NextResponse.json({ addresses: await listAllowedRecipients(userId) });
});
