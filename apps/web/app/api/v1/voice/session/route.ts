import { callVoice } from '@hikiuke/core/voices';
import { getSettings } from '@hikiuke/db/queries/settings';
import { conversationToken, isElevenLabsConfigured } from '@hikiuke/integrations/elevenlabs';
import { NextResponse } from 'next/server';
import { withUser } from '@/lib/api';
import { auth } from '@/lib/auth';

/**
 * Starts a call: with ElevenLabs set up, a one-conversation token (the key stays here), the
 * owner's first name for the greeting and the voice they picked; otherwise the browser's own
 * speech is used.
 */
export const GET = withUser(async ({ userId, request }) => {
  if (!isElevenLabsConfigured()) return NextResponse.json({ engine: 'browser' });
  const session = await auth.api.getSession({ headers: request.headers });
  try {
    const [token, settings] = await Promise.all([conversationToken(), getSettings(userId)]);
    return NextResponse.json({
      engine: 'elevenlabs',
      token,
      firstName: session?.user.name.split(' ')[0] ?? 'there',
      voiceId: callVoice(settings?.callVoice).id,
    });
  } catch (error) {
    console.warn('[voice] token failed', error instanceof Error ? error.message : error);
    return NextResponse.json({ engine: 'browser' });
  }
});
