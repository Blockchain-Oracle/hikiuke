import {
  ACTION_KINDS,
  ALWAYS_ASK,
  AUTHORITY_LEVELS,
  DEFAULT_AUTHORITY,
} from '@hikiuke/core/actions';
import { clearRoutineAuthority } from '@hikiuke/db/queries/routines';
import { getSettings, setAuthority } from '@hikiuke/db/queries/settings';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError, readBody, withUser } from '@/lib/api';

export const GET = withUser(async ({ userId }) => {
  const settings = await getSettings(userId);
  return NextResponse.json({ authority: { ...DEFAULT_AUTHORITY, ...(settings?.authority ?? {}) } });
});

/** What the agent may do alone, per kind of action. The locked floor can't be lifted here. */
export const POST = withUser(async ({ userId, request }) => {
  const body = await readBody(
    request,
    z.object({ kind: z.enum(ACTION_KINDS), level: z.enum(AUTHORITY_LEVELS) }),
  );
  if (!body.ok) return body.response;
  const { kind, level } = body.data;
  if (ALWAYS_ASK.includes(kind) && (level === 'alone' || level === 'known')) {
    return apiError(400, 'locked_floor', 'Payments, bookings and deletions always ask you first.');
  }
  const authority = await setAuthority(userId, kind, level);
  await clearRoutineAuthority(userId, kind);
  return NextResponse.json({ authority: { ...DEFAULT_AUTHORITY, ...authority } });
});
