import { NextResponse } from 'next/server';
import { withUser } from '@/lib/api';
import { voiceStatus } from '@/lib/server/voice-jobs';

/** The voice agent's get_status tool. */
export const GET = withUser(async ({ userId }) =>
  NextResponse.json({ status: await voiceStatus(userId) }),
);
