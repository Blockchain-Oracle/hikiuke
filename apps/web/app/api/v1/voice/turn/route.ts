import { voiceTurn } from '@hikiuke/agent/voice';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { readBody, withUser } from '@/lib/api';
import { auth } from '@/lib/auth';
import { createVoiceJob, voiceStatus } from '@/lib/server/voice-jobs';

const TURN_MAX_CHARS = 2_000;
const HISTORY_MAX = 24;

const turnSchema = z.object({
  text: z.string().trim().min(1).max(TURN_MAX_CHARS),
  history: z
    .array(z.object({ role: z.enum(['owner', 'agent']), text: z.string().max(TURN_MAX_CHARS) }))
    .max(HISTORY_MAX),
});

/**
 * One spoken turn (PLAN M6): the owner's words in, the agent's spoken reply out, plus any job it
 * opened. A job opened by voice is a normal job: its own thread, the same approvals, marked voice.
 */
export const POST = withUser(async ({ userId, request }) => {
  const body = await readBody(request, turnSchema);
  if (!body.ok) return body.response;
  const session = await auth.api.getSession({ headers: request.headers });
  const ownerName = session?.user.name.split(' ')[0] ?? 'the owner';

  const opened: Array<{ threadId: string | null; title: string }> = [];
  const result = await voiceTurn({
    ownerName,
    history: body.data.history,
    text: body.data.text,
    createJob: async (jobRequest) => {
      const created = await createVoiceJob(userId, jobRequest);
      if (!created.ok) return created;
      opened.push({ threadId: created.threadId, title: created.title });
      return { ok: true, title: created.title };
    },
    status: () => voiceStatus(userId),
  });
  return NextResponse.json({ reply: result.reply, opened });
});
