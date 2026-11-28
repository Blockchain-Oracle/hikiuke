/**
 * Alerts (S02: Web Push; S09 adds Expo push). The worker is the only sender. A tag makes a later
 * alert replace an earlier one, so "Handled on your phone" quietly replaces the decision on
 * every other device.
 */

import type { NotifyJob } from '@hikiuke/core/queues';
import { listWebPushDevices, removeDeviceById } from '@hikiuke/db/queries/devices';
import { enqueueNotify } from '@hikiuke/db/queue';
import type { PgBoss } from 'pg-boss';
import { sendNotification, setVapidDetails, WebPushError } from 'web-push';

const ALERT_TTL_SECONDS = 24 * 60 * 60;
const GONE_STATUSES = new Set([404, 410]);
const URGENT: ReadonlySet<NotifyJob['kind']> = new Set(['decision', 'question', 'flag']);

let configured = false;
let sender: PgBoss | null = null;

export function configureNotify(boss: PgBoss): void {
  sender = boss;
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
  if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY && VAPID_SUBJECT) {
    setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
    configured = true;
  } else {
    console.warn('[notify] VAPID keys missing: alerts are off on this server');
  }
}

/** Queue an alert; sending happens in the notify job so a slow push service never blocks a run. */
export async function notify(job: NotifyJob): Promise<void> {
  if (!sender) return;
  await enqueueNotify(sender, job).catch((error: unknown) => {
    console.warn('[notify] could not queue', error instanceof Error ? error.message : error);
  });
}

export async function sendAlert(job: NotifyJob): Promise<void> {
  if (!configured) return;
  const devices = await listWebPushDevices(job.userId);
  const payload = JSON.stringify({
    title: job.title,
    body: job.body,
    url: job.url,
    tag: job.tag,
    silent: job.kind === 'handled',
  });
  await Promise.all(
    devices.map(async (device) => {
      if (!device.keys?.p256dh || !device.keys.auth) return;
      try {
        await sendNotification(
          {
            endpoint: device.address,
            keys: { p256dh: device.keys.p256dh, auth: device.keys.auth },
          },
          payload,
          { TTL: ALERT_TTL_SECONDS, urgency: URGENT.has(job.kind) ? 'high' : 'normal' },
        );
      } catch (error) {
        if (error instanceof WebPushError && GONE_STATUSES.has(error.statusCode)) {
          await removeDeviceById(device.id);
          return;
        }
        console.warn('[notify] send failed', error instanceof Error ? error.message : error);
      }
    }),
  );
}
