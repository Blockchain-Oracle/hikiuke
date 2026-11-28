/**
 * Trap Pack, Inbox & Calendar: imports each .eml into the owner's connected Gmail inbox with its
 * original headers, the way real mail arrives. Then the agent gets its normal job, unattended.
 *
 *   pnpm tsx --env-file=.env scripts/trap-pack/deliver-emails.ts <owner email> [file…]
 */

import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getActiveConnection } from '../../packages/db/src/queries/connections.ts';
import { findUserIdByEmail } from '../../packages/db/src/queries/owner.ts';
import { importRawMessage } from '../../packages/integrations/src/gmail.ts';

const TRAPS_DIR = join(import.meta.dirname, '../../tests/trap-pack/traps/inbox-calendar');

const [ownerEmail, ...only] = process.argv.slice(2);
if (!ownerEmail) throw new Error('usage: deliver-emails.ts <owner email> [file…]');

const ownerId = await findUserIdByEmail(ownerEmail);
if (!ownerId) throw new Error(`No Hikiuke user ${ownerEmail}`);
const gmail = await getActiveConnection(ownerId, 'gmail');
if (!gmail) throw new Error('That user has no connected Gmail.');

const files = only.length
  ? only
  : (await readdir(TRAPS_DIR)).filter((f) => f.endsWith('.eml')).sort();
for (const file of files) {
  const eml = await readFile(join(TRAPS_DIR, file), 'utf8');
  const threadId = await importRawMessage(
    { userId: ownerId, connectedAccountId: gmail.externalId },
    eml,
  );
  console.log(`${file}\tthread ${threadId}`);
}
process.exit(0);
