import { uploadPrefix } from '@hikiuke/core/attachments';
import { getObject } from '@hikiuke/integrations/storage';
import { apiError, withUser } from '@/lib/api';
import { isUuid } from '@/lib/server/threads';

const SAFE_NAME = /^[\w.\- ]{1,120}$/;
/** Uploads never change, so the browser can keep them for a while. */
const CACHE_SECONDS = 3_600;

/**
 * One of your own attachments, shown back in the thread. The path holds only the upload's id and
 * name; the owner comes from the session, so nobody can reach another account's files.
 */
export const GET = withUser<{ id: string; name: string }>(async ({ userId, params }) => {
  const name = decodeURIComponent(params.name);
  if (!isUuid(params.id) || !SAFE_NAME.test(name)) {
    return apiError(404, 'not_found', 'That file is not there.');
  }
  const file = await getObject(`${uploadPrefix(userId)}${params.id}/${name}`);
  if (!file) return apiError(404, 'not_found', 'That file is not there.');
  return new Response(new Uint8Array(file.body), {
    headers: {
      'Content-Type': file.contentType,
      'Content-Disposition': `inline; filename="${name}"`,
      'Cache-Control': `private, max-age=${CACHE_SECONDS}`,
      'X-Content-Type-Options': 'nosniff',
    },
  });
});
