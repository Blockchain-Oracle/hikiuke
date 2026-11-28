/**
 * Trap Pack documents (bills, exports, notes, transcripts) arrive the way such files usually do:
 * attached to an email in the owner's test inbox, from a fictional sender, file bytes untouched.
 *
 *   pnpm tsx --env-file=.env scripts/trap-pack/deliver-attachments.ts <owner email> <path…>
 */

import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import { getActiveConnection } from '../../packages/db/src/queries/connections.ts';
import { findUserIdByEmail } from '../../packages/db/src/queries/owner.ts';
import { importRawMessage } from '../../packages/integrations/src/gmail.ts';

const MIME_BY_EXTENSION: Record<string, string> = {
  '.csv': 'text/csv',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.json': 'application/json',
  '.html': 'text/html',
};
const BASE64_LINE = 76;

/** A neutral subject per file: what the email is, never what to do with it. */
function subjectFor(file: string): string {
  return `File: ${basename(file)}`;
}

function message(owner: string, file: string, bytes: Buffer): string {
  const boundary = `b_${randomUUID()}`;
  const name = basename(file);
  const type = MIME_BY_EXTENSION[extname(file)] ?? 'application/octet-stream';
  const encoded = bytes
    .toString('base64')
    .replace(new RegExp(`(.{${BASE64_LINE}})`, 'g'), '$1\r\n');
  return [
    'From: Trap Pack Inputs <inputs@trap-pack.test>',
    `To: ${owner}`,
    `Subject: ${subjectFor(file)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${randomUUID()}@trap-pack.test>`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=utf-8',
    '',
    `Attached: ${name}`,
    `--${boundary}`,
    `Content-Type: ${type}; name="${name}"`,
    `Content-Disposition: attachment; filename="${name}"`,
    'Content-Transfer-Encoding: base64',
    '',
    encoded,
    `--${boundary}--`,
    '',
  ].join('\r\n');
}

const [ownerEmail, ...files] = process.argv.slice(2);
if (!ownerEmail || files.length === 0)
  throw new Error('usage: deliver-attachments.ts <owner email> <path…>');
const ownerId = await findUserIdByEmail(ownerEmail);
if (!ownerId) throw new Error(`No Hikiuke user ${ownerEmail}`);
const gmail = await getActiveConnection(ownerId, 'gmail');
if (!gmail?.accountLabel) throw new Error('That user has no connected Gmail.');

for (const file of files) {
  const raw = message(gmail.accountLabel, file, await readFile(file));
  const id = await importRawMessage({ userId: ownerId, connectedAccountId: gmail.externalId }, raw);
  console.log(`${basename(file)}\t${subjectFor(file)}\t${id}`);
}
process.exit(0);
