import { ROUTINE_TEMPLATE_INFO } from '@hikiuke/core/routines';
import { getActiveConnection } from '@hikiuke/db/queries/connections';
import { deleteRoutine, getRoutineByTemplate, insertRoutine } from '@hikiuke/db/queries/routines';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError, readBody, withUser } from '@/lib/api';
import { resumeRoutine } from '@/lib/server/routine-connections';

const TEMPLATE = 'pr_review';

export const GET = withUser(async ({ userId }) => {
  const routine = await getRoutineByTemplate(userId, TEMPLATE);
  return NextResponse.json({ enabled: routine?.status === 'active', exists: Boolean(routine) });
});

/**
 * Review pull requests: on watches every repository the owner gave the GitHub App (GitHub's own
 * repository picker is the scope); off removes the routine. Posting still follows authority.
 */
export const POST = withUser(async ({ userId, request }) => {
  const body = await readBody(request, z.object({ enabled: z.boolean() }));
  if (!body.ok) return body.response;
  const existing = await getRoutineByTemplate(userId, TEMPLATE);

  if (!body.data.enabled) {
    if (existing) await deleteRoutine(userId, existing.id);
    return NextResponse.json({ enabled: false });
  }
  if (existing?.status === 'active') return NextResponse.json({ enabled: true });
  if (existing) {
    const resumed = await resumeRoutine(userId, existing.id);
    if (!resumed.ok) return apiError(409, resumed.code, resumed.message);
    return NextResponse.json({ enabled: true });
  }
  if (!(await getActiveConnection(userId, 'github'))) {
    return apiError(409, 'not_connected:github', 'Connect GitHub first.');
  }
  const info = ROUTINE_TEMPLATE_INFO.pr_review;
  await insertRoutine({
    userId,
    template: TEMPLATE,
    name: info.name,
    instruction: info.instruction,
    trigger: { kind: 'pull_request', repos: [] },
    authority: {},
  });
  return NextResponse.json({ enabled: true });
});
