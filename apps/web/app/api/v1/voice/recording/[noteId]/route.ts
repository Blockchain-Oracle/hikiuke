import { getAgentNote } from '@hikiuke/db/queries/notes';
import { getObject } from '@hikiuke/integrations/storage';
import { apiError, withUser } from '@/lib/api';
import { isUuid } from '@/lib/server/threads';

/** A call's recording, to its owner only. */
export const GET = withUser<{ noteId: string }>(async ({ userId, params }) => {
  if (!isUuid(params.noteId)) return apiError(404, 'not_found', 'No such call.');
  const note = await getAgentNote(userId, params.noteId);
  const key = note?.data.recordingKey;
  if (!note || typeof key !== 'string')
    return apiError(404, 'not_found', 'No recording for this call.');
  const object = await getObject(key);
  if (!object) return apiError(404, 'not_found', 'The recording is gone.');
  return new Response(Buffer.from(object.body), {
    headers: {
      'Content-Type': object.contentType ?? 'audio/mpeg',
      'Cache-Control': 'private, max-age=86400',
    },
  });
});
