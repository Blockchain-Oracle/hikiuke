import { MAX_CARDS_PER_EMAIL } from '@hikiuke/core/suggestions';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError, readBody, withUser } from '@/lib/api';
import { actOnCard } from '@/lib/server/cards';

/** The owner tapped a suggestion card: do it (with the stored values) or put it away. */
export const POST = withUser<{ noteId: string; index: string }>(
  async ({ userId, params, request }) => {
    const index = Number(params.index);
    if (!Number.isInteger(index) || index < 0 || index >= MAX_CARDS_PER_EMAIL) {
      return apiError(400, 'bad_index', 'No such card.');
    }
    const body = await readBody(request, z.object({ action: z.enum(['accept', 'dismiss']) }));
    if (!body.ok) return body.response;
    const result = await actOnCard(userId, params.noteId, index, body.data.action);
    if (!result.ok) return apiError(result.status, result.code, result.message);
    return NextResponse.json({ outcome: result.outcome });
  },
);
