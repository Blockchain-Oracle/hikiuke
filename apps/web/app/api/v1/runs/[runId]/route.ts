import { NextResponse } from 'next/server';
import { apiError, withUser } from '@/lib/api';
import { loadRunDetail } from '@/lib/server/run-detail';

export const GET = withUser<{ runId: string }>(async ({ userId, params }) => {
  const detail = await loadRunDetail(userId, params.runId);
  if (!detail)
    return apiError(404, 'not_found', "This run doesn't exist, or it belongs to another account.");
  return NextResponse.json(detail);
});
