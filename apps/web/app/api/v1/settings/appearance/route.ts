import { sanitizeAppearance } from '@hikiuke/core/appearance';
import { getSettings, setAppearance } from '@hikiuke/db/queries/settings';
import { NextResponse } from 'next/server';
import { withUser } from '@/lib/api';

export const GET = withUser(async ({ userId }) => {
  const settings = await getSettings(userId);
  return NextResponse.json({ appearance: sanitizeAppearance(settings?.appearance) });
});

/** Saves the whole appearance; anything invalid falls back to its default instead of failing. */
export const PUT = withUser(async ({ userId, request }) => {
  const appearance = sanitizeAppearance(await request.json().catch(() => null));
  await setAppearance(userId, appearance);
  return NextResponse.json({ appearance });
});
