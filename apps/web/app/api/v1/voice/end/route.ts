import { QUEUES } from '@hikiuke/core/queues';
import { insertAgentNote } from '@hikiuke/db/queries/notes';
import { ensureAgentThread } from '@hikiuke/db/queries/threads';
import { getSender } from '@hikiuke/db/queue';
import { isElevenLabsConfigured } from '@hikiuke/integrations/elevenlabs';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { readBody, withUser } from '@/lib/api';

const LINE_MAX_CHARS = 2_000;
const LINES_MAX = 200;
const SECONDS_MAX = 60 * 60 * 3;
const RECORDING_FIRST_TRY_SECONDS = 10;
const SECONDS_PER_MINUTE = 60;

const endSchema = z.object({
  seconds: z.number().int().min(0).max(SECONDS_MAX),
  transcript: z
    .array(z.object({ role: z.enum(['owner', 'agent']), text: z.string().max(LINE_MAX_CHARS) }))
    .max(LINES_MAX),
  opened: z.array(z.object({ threadId: z.string().nullable(), title: z.string() })).max(LINES_MAX),
  /** Set for an ElevenLabs call: its recording and transcript are fetched once it's processed. */
  conversationId: z
    .string()
    .regex(/^[A-Za-z0-9_-]{6,80}$/)
    .optional(),
});

/** After a call: one note in the agent thread with how long it was, what it opened, and the transcript. */
export const POST = withUser(async ({ userId, request }) => {
  const body = await readBody(request, endSchema);
  if (!body.ok) return body.response;
  const { seconds, transcript, opened, conversationId } = body.data;
  if (transcript.length === 0 && !conversationId)
    return NextResponse.json({ ok: true, threadId: null });
  const length =
    seconds < SECONDS_PER_MINUTE
      ? 'under a minute'
      : `${Math.round(seconds / SECONDS_PER_MINUTE)} min`;
  const jobs =
    opened.length === 0
      ? 'No jobs opened.'
      : `Opened ${opened.length === 1 ? 'a thread' : `${opened.length} threads`}: ${opened.map((o) => o.title).join('; ')}.`;
  const note = await insertAgentNote({
    userId,
    kind: 'call',
    body: `Call with you · ${length}. ${jobs}`,
    data: {
      seconds,
      transcript,
      opened,
      ...(conversationId ? { conversationId, recordingState: 'pending' } : {}),
    },
  });
  if (conversationId && isElevenLabsConfigured()) {
    await (await getSender()).send(
      QUEUES.voiceRecording,
      { userId, noteId: note.id, conversationId },
      { startAfter: RECORDING_FIRST_TRY_SECONDS },
    );
  }
  // The call window links to where the note landed: the agent thread.
  const agentThread = await ensureAgentThread(userId);
  return NextResponse.json({ ok: true, threadId: agentThread.id });
});
