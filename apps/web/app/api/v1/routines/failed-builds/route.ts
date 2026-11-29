import { z } from 'zod';
import { readBody, withUser } from '@/lib/api';
import { githubRoutineState, setGitHubRoutine } from '@/lib/server/github-routines';

/** Diagnose failed builds: every repository the owner gave the GitHub App. */
export const GET = withUser(async ({ userId }) => githubRoutineState(userId, 'build_diagnosis'));

export const POST = withUser(async ({ userId, request }) => {
  const body = await readBody(request, z.object({ enabled: z.boolean() }));
  if (!body.ok) return body.response;
  return setGitHubRoutine(userId, 'build_diagnosis', body.data.enabled);
});
