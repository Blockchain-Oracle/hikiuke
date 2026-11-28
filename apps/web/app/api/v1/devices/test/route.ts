import { enqueueNotify, getSender } from '@hikiuke/db/queue';
import { NextResponse } from 'next/server';
import { withUser } from '@/lib/api';

/** Sends a test alert to every device of the owner, so they see what an alert looks like. */
export const POST = withUser(async ({ userId }) => {
  await enqueueNotify(await getSender(), {
    userId,
    kind: 'test',
    tag: 'test',
    title: 'Alerts are on',
    body: "This is how I'll reach you when something needs you. Tap to open Needs you.",
    url: '/needs-you',
  });
  return NextResponse.json({ ok: true });
});
