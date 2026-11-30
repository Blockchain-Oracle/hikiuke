import { getObject } from '@hikiuke/integrations/storage';
import { apiError } from '@/lib/api';
import { liveShare } from '@/lib/server/replay';

const FRAME_KEY = /^runs\/([0-9a-f-]{36})\/frames\/\d+\.jpg$/;
const CACHE_SECONDS = 3_600;

/**
 * A recording frame of a shared run, for its public replay page. Only frames of the run the live
 * link points at; nothing else in storage is reachable from here.
 */
export async function GET(request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const link = await liveShare(token);
  if (!link) return apiError(404, 'not_found', 'This replay link has expired or was turned off.');
  const key = new URL(request.url).searchParams.get('key') ?? '';
  const match = FRAME_KEY.exec(key);
  if (!match || match[1] !== link.runId)
    return apiError(400, 'bad_key', 'Not a frame of this run.');
  const object = await getObject(key);
  if (!object) return apiError(404, 'not_found', 'That frame is gone.');
  return new Response(Buffer.from(object.body), {
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': `private, max-age=${CACHE_SECONDS}`,
      'X-Robots-Tag': 'noindex',
    },
  });
}
