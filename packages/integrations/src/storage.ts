/**
 * Object storage (S3 API; SeaweedFS in docker compose) for what doesn't belong in Postgres rows:
 * replay frames and the files owners attach. Objects are private; the web app serves them to their
 * owner through an authenticated route, and deleting an account deletes them.
 */

import {
  CopyObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

const LOCAL_ENDPOINT = 'http://127.0.0.1:8333';
const DEFAULT_BUCKET = 'hikiuke';
/** The most keys one S3 DeleteObjects call takes. */
const DELETE_BATCH = 1_000;

let client: S3Client | null = null;

function s3(): S3Client {
  client ??= new S3Client({
    endpoint: process.env.S3_ENDPOINT ?? LOCAL_ENDPOINT,
    region: 'us-east-1',
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY ?? 'hikiuke',
      secretAccessKey: process.env.S3_SECRET_KEY ?? '',
    },
  });
  return client;
}

const bucket = () => process.env.S3_BUCKET ?? DEFAULT_BUCKET;

export async function putObject(key: string, body: Uint8Array, contentType: string): Promise<void> {
  await s3().send(
    new PutObjectCommand({ Bucket: bucket(), Key: key, Body: body, ContentType: contentType }),
  );
}

export async function getObject(
  key: string,
): Promise<{ body: Uint8Array; contentType: string } | null> {
  try {
    const result = await s3().send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
    const body = await result.Body?.transformToByteArray();
    return body ? { body, contentType: result.ContentType ?? 'application/octet-stream' } : null;
  } catch {
    return null;
  }
}

/** Replay frames live under the run, so access checks and deletion follow the run. */
export function frameKey(runId: string, stamp: number): string {
  return `${runPrefix(runId)}frames/${stamp}.jpg`;
}

export function runPrefix(runId: string): string {
  return `runs/${runId}/`;
}

/** Every key under a prefix, page by page. */
async function listKeys(prefix: string): Promise<string[]> {
  const keys: string[] = [];
  let token: string | undefined;
  do {
    const page = await s3().send(
      new ListObjectsV2Command({ Bucket: bucket(), Prefix: prefix, ContinuationToken: token }),
    );
    for (const item of page.Contents ?? []) if (item.Key) keys.push(item.Key);
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  return keys;
}

async function deleteKeys(keys: readonly string[]): Promise<void> {
  for (let i = 0; i < keys.length; i += DELETE_BATCH) {
    const batch = keys.slice(i, i + DELETE_BATCH).map((Key) => ({ Key }));
    await s3().send(
      new DeleteObjectsCommand({ Bucket: bucket(), Delete: { Objects: batch, Quiet: true } }),
    );
  }
}

/** Deletes everything under a prefix (an account's uploads, a run's frames). Returns how many. */
export async function deletePrefix(prefix: string): Promise<number> {
  const keys = await listKeys(prefix);
  await deleteKeys(keys);
  return keys.length;
}

/** Moves everything under one prefix to another (a trial's uploads to the account it's kept with). */
export async function movePrefix(from: string, to: string): Promise<number> {
  const keys = await listKeys(from);
  for (const key of keys) {
    const source = `${bucket()}/${key}`.split('/').map(encodeURIComponent).join('/');
    await s3().send(
      new CopyObjectCommand({
        Bucket: bucket(),
        Key: `${to}${key.slice(from.length)}`,
        CopySource: source,
      }),
    );
  }
  await deleteKeys(keys);
  return keys.length;
}
