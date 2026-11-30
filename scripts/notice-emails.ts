/**
 * Puts the fictional emails in tests/notice/ into a connected Gmail inbox (Gmail import, original
 * headers), so "It notices, and suggests" can be walked on the real path: webhook, triage, the
 * second look, cards in the Hikiuke chat. Each email is dated now.
 *
 *   pnpm notice:emails <owner email> [file…]
 */

import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getActiveConnection } from '../packages/db/src/queries/connections.ts';
import { findUserIdByEmail } from '../packages/db/src/queries/owner.ts';
import { importRawMessage } from '../packages/integrations/src/gmail.ts';

const EMAILS_DIR = join(import.meta.dirname, '../tests/notice');

const [ownerEmail, ...only] = process.argv.slice(2);
if (!ownerEmail) throw new Error('usage: notice-emails.ts <owner email> [file…]');

const ownerId = await findUserIdByEmail(ownerEmail);
if (!ownerId) throw new Error(`No Hikiuke user ${ownerEmail}`);
const gmail = await getActiveConnection(ownerId, 'gmail');
if (!gmail) throw new Error('That user has no connected Gmail.');

const files = only.length
  ? only
  : (await readdir(EMAILS_DIR)).filter((f) => f.endsWith('.eml')).sort();
for (const file of files) {
  const eml = (await readFile(join(EMAILS_DIR, file), 'utf8'))
    .replace('{{DATE}}', new Date().toUTCString().replace('GMT', '+0000'))
    .replace('{{ID}}', randomUUID())
    .replace(/\r?\n/g, '\r\n');
  const threadId = await importRawMessage(
    { userId: ownerId, connectedAccountId: gmail.externalId },
    eml,
  );
  console.log(`${file}\tthread ${threadId}`);
}
process.exit(0);
