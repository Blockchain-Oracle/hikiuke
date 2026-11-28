/**
 * Pulls redacted traces from a running Hikiuke into traces/, through the API (never from a
 * worker's disk), so what lands in the repo is exactly what the export endpoint allows.
 *
 *   HIKIUKE_URL=https://app.example.com HIKIUKE_TOKEN=<session token> pnpm traces:pull [runId…]
 */

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const base = process.env.HIKIUKE_URL ?? process.env.BETTER_AUTH_URL;
const token = process.env.HIKIUKE_TOKEN;
if (!base || !token)
  throw new Error('Set HIKIUKE_URL and HIKIUKE_TOKEN (a session token for your account).');

const headers = { Authorization: `Bearer ${token}` };
const outDir = join(import.meta.dirname, '../traces');

async function get<T>(path: string): Promise<T> {
  const response = await fetch(new URL(path, base), { headers });
  if (!response.ok) throw new Error(`${path}: ${response.status} ${await response.text()}`);
  return (await response.json()) as T;
}

const ids = process.argv.slice(2);
const runIds = ids.length
  ? ids
  : (await get<{ runs: Array<{ id: string; status: string }> }>('/api/v1/runs')).runs
      .filter((r) => ['succeeded', 'stopped', 'failed', 'partly_done'].includes(r.status))
      .map((r) => r.id);

await mkdir(outDir, { recursive: true });
for (const id of runIds) {
  const trace = await get<{ run: { createdAt: string } }>(`/api/v1/runs/${id}/trace`);
  const day = trace.run.createdAt.slice(0, 10);
  const file = join(outDir, `${day}-${id}.json`);
  await writeFile(file, `${JSON.stringify(trace, null, 2)}\n`);
  console.log(file);
}
