/**
 * The voices Hikiuke can speak with on calls: ElevenLabs library voices it recommends for live
 * agents (conversational, live moderation off), each picked by the owner in Settings › Voice.
 * https://elevenlabs.io/docs/eleven-agents/customization/voice/best-practices/conversational-voice-design
 */

export interface CallVoice {
  readonly id: string;
  readonly name: string;
  /** How it sounds, in a few words. */
  readonly sound: string;
  readonly accent: string;
}

export const CALL_VOICES: readonly CallVoice[] = [
  {
    id: 'OYTbf65OHHFELVut7v2H',
    name: 'Hope',
    sound: 'Natural, clear and calm',
    accent: 'American',
  },
  {
    id: 'kdmDKE6EkgrWrrykO9Qt',
    name: 'Alexandra',
    sound: 'Realistic and chatty',
    accent: 'American',
  },
  {
    id: 'g6xIsTj2HwM6VR4iXFCw',
    name: 'Jessica',
    sound: 'Warm and articulate',
    accent: 'American',
  },
  { id: 'L0Dsvb3SLTyegXwtm47J', name: 'Archer', sound: 'Calm and steady', accent: 'British' },
  { id: '1SM7GgM6IMuvQlz2BwM3', name: 'Mark', sound: 'Relaxed and natural', accent: 'American' },
  {
    id: 'HDA9tsk27wYi3uq0fPcK',
    name: 'Stuart',
    sound: 'Friendly and professional',
    accent: 'Australian',
  },
];

export const DEFAULT_CALL_VOICE_ID = 'OYTbf65OHHFELVut7v2H';

export function callVoice(id: string | null | undefined): CallVoice {
  return (
    CALL_VOICES.find((v) => v.id === id) ??
    (CALL_VOICES.find((v) => v.id === DEFAULT_CALL_VOICE_ID) as CallVoice)
  );
}
