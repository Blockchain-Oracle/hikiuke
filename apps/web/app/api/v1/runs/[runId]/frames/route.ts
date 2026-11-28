import { getRun } from '@hikiuke/db/queries/runs';
import { getObject } from '@hikiuke/integrations/storage';
import { apiError, withUser } from '@/lib/api';

const FRAME_KEY = /^runs\/([0-9a-f-]{36})\/frames\/\d+\.jpg$/;

/** A Replay frame of the owner's own run. Frames never leave through any other route. */
export const GET = withUser<{ runId: string }>(async ({ userId, params, request }) => {
  const key = new URL(request.url).searchParams.get('key') ?? '';
  const match = FRAME_KEY.exec(key);
  if (!match || match[1] !== params.runId)
    return apiError(400, 'bad_key', 'Not a frame of this run.');
  if (!(await getRun(userId, params.runId))) return apiError(404, 'not_found', 'Run not found.');
  const object = await getObject(key);
  if (!object) return apiError(404, 'not_found', 'That frame is gone.');
  return new Response(Buffer.from(object.body), {
    headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400, immutable' },
  });
});
