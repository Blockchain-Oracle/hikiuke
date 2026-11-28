import type { ActionKind, AuthorityLevel } from '@hikiuke/core/actions';
import { eq } from 'drizzle-orm';
import { db } from '../client.ts';
import { userSettings } from '../schema.ts';

export async function getSettings(userId: string) {
  const [row] = await db.select().from(userSettings).where(eq(userSettings.userId, userId));
  return row ?? null;
}

/** Captured from the browser on first sign-in, so schedules run in the user's own time. */
export async function setTimezone(userId: string, timezone: string) {
  await db
    .insert(userSettings)
    .values({ userId, timezone })
    .onConflictDoUpdate({ target: userSettings.userId, set: { timezone } });
}

/** The owner's authority for one kind of action. Routines follow it unless they set their own. */
export async function setAuthority(userId: string, kind: ActionKind, level: AuthorityLevel) {
  const current = (await getSettings(userId))?.authority ?? {};
  const authority = { ...current, [kind]: level };
  await db
    .insert(userSettings)
    .values({ userId, authority })
    .onConflictDoUpdate({ target: userSettings.userId, set: { authority } });
  return authority;
}
