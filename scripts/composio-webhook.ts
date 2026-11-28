/**
 * Points the Composio project's webhook at a deployed Hikiuke and prints the signing secret.
 * Put the secret in COMPOSIO_WEBHOOK_SECRET (Coolify env or .env).
 *
 *   pnpm composio:webhook https://app.example.com
 */

import { subscribeWebhook } from '../packages/integrations/src/composio-triggers.ts';

const origin = process.argv[2];
if (!origin?.startsWith('https://'))
  throw new Error('usage: composio:webhook https://<your app origin>');
const subscription = await subscribeWebhook(new URL('/api/webhooks/composio', origin).toString());
const secret = (subscription as { secret?: string }).secret;
console.log(`Webhook: ${new URL('/api/webhooks/composio', origin)}`);
console.log(
  secret
    ? `COMPOSIO_WEBHOOK_SECRET=${secret}`
    : 'No secret returned; rotate it in the Composio dashboard.',
);
