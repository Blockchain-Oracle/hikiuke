import { CALL_VOICES, callVoice } from '@hikiuke/core/voices';
import { getSettings, setCallVoice } from '@hikiuke/db/queries/settings';
import { callVoicePreviews, isElevenLabsConfigured } from '@hikiuke/integrations/elevenlabs';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError, readBody, withUser } from '@/lib/api';

const voiceSchema = z.object({ voice: z.string().min(1).max(64) });

async function voices() {
  const previews = isElevenLabsConfigured() ? await callVoicePreviews().catch(() => ({})) : {};
  return CALL_VOICES.map((v) => ({
    ...v,
    preview: (previews as Record<string, string>)[v.id] ?? null,
  }));
}

/** The voices Hikiuke can speak with on calls, each with a sample, and the one the owner picked. */
export const GET = withUser(async ({ userId }) => {
  const settings = await getSettings(userId);
  return NextResponse.json({ voice: callVoice(settings?.callVoice).id, voices: await voices() });
});

export const PUT = withUser(async ({ userId, request }) => {
  const body = await readBody(request, voiceSchema);
  if (!body.ok) return body.response;
  if (!CALL_VOICES.some((v) => v.id === body.data.voice)) {
    return apiError(400, 'unknown_voice', 'Pick one of the voices listed.');
  }
  await setCallVoice(userId, body.data.voice);
  return NextResponse.json({ voice: body.data.voice });
});
