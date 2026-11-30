import { randomUUID } from 'node:crypto';
import { uploadPrefix } from '@hikiuke/core/attachments';
import { putObject } from '@hikiuke/integrations/storage';
import { NextResponse } from 'next/server';
import { apiError, withUser } from '@/lib/api';

/** The same cap the agent's file reader has. */
const UPLOAD_MAX_BYTES = 10 * 1024 * 1024;
const NAME_MAX_CHARS = 120;
/** What a job can read: photos (read with Claude vision), PDFs and plain text. */
const ALLOWED_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'text/plain',
  'text/csv',
  'text/markdown',
]);

/**
 * A photo or file the owner attaches to a job ("show it the paper"). Stored under the owner, read
 * only by their own runs, and treated as untrusted content when it's read.
 */
export const POST = withUser(async ({ userId, request }) => {
  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) return apiError(400, 'no_file', 'Attach one file.');
  if (!ALLOWED_TYPES.has(file.type)) {
    return apiError(415, 'unsupported', 'Attach a photo (JPEG, PNG, WebP), a PDF or a text file.');
  }
  if (file.size === 0 || file.size > UPLOAD_MAX_BYTES) {
    return apiError(413, 'too_big', 'Attach a file under 10 MB.');
  }
  const name = file.name.replace(/[^\w.\- ]+/g, '_').slice(0, NAME_MAX_CHARS) || 'file';
  const key = `${uploadPrefix(userId)}${randomUUID()}/${name}`;
  await putObject(key, new Uint8Array(await file.arrayBuffer()), file.type);
  return NextResponse.json({ key, name, type: file.type, size: file.size }, { status: 201 });
});
