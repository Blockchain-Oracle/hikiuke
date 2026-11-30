import { deleteAccountEverywhere } from '@hikiuke/agent/account';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { readBody, withUser } from '@/lib/api';

const confirmSchema = z.object({ confirm: z.literal('delete') });

/**
 * Delete this account (messenger.md §8): revokes every connection at its provider, then deletes
 * every row, which signs it out everywhere. The body must say `delete`, typed by the owner.
 */
export const DELETE = withUser(async ({ userId, request }) => {
  const body = await readBody(request, confirmSchema);
  if (!body.ok) return body.response;
  const receipt = await deleteAccountEverywhere(userId);
  return NextResponse.json({ ok: true, ...receipt });
});
