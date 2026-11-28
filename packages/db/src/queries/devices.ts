/** Devices with alerts on: Web Push endpoints now, Expo push tokens with the phone app. */

import { and, eq } from 'drizzle-orm';
import { db } from '../client.ts';
import { devices } from '../schema.ts';

export async function upsertWebPushDevice(
  userId: string,
  endpoint: string,
  keys: { p256dh: string; auth: string },
  label: string | null,
) {
  const now = new Date();
  const [row] = await db
    .insert(devices)
    .values({ userId, kind: 'webpush', address: endpoint, keys, label, lastSeenAt: now })
    .onConflictDoUpdate({
      target: [devices.kind, devices.address],
      set: { userId, keys, label, lastSeenAt: now },
    })
    .returning();
  return row;
}

export async function listWebPushDevices(userId: string) {
  return db
    .select()
    .from(devices)
    .where(and(eq(devices.userId, userId), eq(devices.kind, 'webpush')));
}

export async function removeDevice(userId: string, address: string) {
  await db.delete(devices).where(and(eq(devices.userId, userId), eq(devices.address, address)));
}

/** A push service said the subscription is gone (404/410): forget it. */
export async function removeDeviceById(deviceId: string) {
  await db.delete(devices).where(eq(devices.id, deviceId));
}
