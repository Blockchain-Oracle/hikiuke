import { dismissNotice } from '@hikiuke/db/queries/notices';
import { NextResponse } from 'next/server';
import { apiError, withUser } from '@/lib/api';

export const POST = withUser<{ noticeId: string }>(async ({ userId, params }) => {
  const dismissed = await dismissNotice(userId, params.noticeId).catch(() => null);
  if (!dismissed)
    return apiError(
      404,
      'not_found',
      "This notice doesn't exist, or it belongs to another account.",
    );
  return NextResponse.json({ ok: true });
});
