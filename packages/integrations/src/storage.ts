/**
 * Object storage (S3 API; SeaweedFS in docker compose) for what doesn't belong in Postgres rows:
 * replay frames now, PDFs and exported traces later. Objects are private; the web app serves them
 * to their owner through an authenticated route.
 */

import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

const LOCAL_ENDPOINT = 'http://127.0.0.1:8333';
const DEFAULT_BUCKET = 'hikiuke';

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

/** Files the owner hands over live under the owner, so only their own runs can read them. */
export function uploadPrefix(userId: string): string {
  return `uploads/${userId}/`;
}

/** Replay frames live under the run, so access checks and deletion follow the run. */
export function frameKey(runId: string, stamp: number): string {
  return `runs/${runId}/frames/${stamp}.jpg`;
}
