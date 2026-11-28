import { appendEvents } from '@hikiuke/db/queries/events';
import { answerQuestion } from '@hikiuke/db/queries/questions';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError, readBody, withUser } from '@/lib/api';
import { advance } from '@/lib/server/queue';
import { questionView } from '@/lib/server/views';

const answerSchema = z.object({ answer: z.string().trim().min(1).max(4_000) });

export const POST = withUser<{ questionId: string }>(async ({ userId, request, params }) => {
  const body = await readBody(request, answerSchema);
  if (!body.ok) return body.response;
  const answered = await answerQuestion(userId, params.questionId, body.data.answer);
  if (!answered) return apiError(409, 'not_open', 'This question was already answered or closed.');
  await appendEvents({ id: answered.runId, userId }, [
    {
      kind: 'question',
      payload: { questionId: answered.id, text: 'You answered', answer: body.data.answer },
    },
  ]);
  await advance(answered.runId);
  return NextResponse.json({ question: questionView(answered) });
});
