import 'server-only';

import { ROUTINE_TEMPLATE_INFO } from '@hikiuke/core/routines';
import { getActiveConnection } from '@hikiuke/db/queries/connections';
import { deleteRoutine, getRoutineByTemplate, insertRoutine } from '@hikiuke/db/queries/routines';
import { NextResponse } from 'next/server';
import { apiError } from '@/lib/api';
import { resumeRoutine } from './routine-connections';

/** Routines woken by GitHub. Their scope is the repositories the owner gave the app on GitHub. */
export const GITHUB_ROUTINES = {
  pr_review: { kind: 'pull_request' },
  build_diagnosis: { kind: 'check_failed' },
} as const;

export type GitHubRoutine = keyof typeof GITHUB_ROUTINES;

export async function githubRoutineState(userId: string, template: GitHubRoutine) {
  const routine = await getRoutineByTemplate(userId, template);
  return NextResponse.json({ enabled: routine?.status === 'active', exists: Boolean(routine) });
}

/** On creates (or resumes) the routine; off removes it. Posting still follows authority. */
export async function setGitHubRoutine(userId: string, template: GitHubRoutine, enabled: boolean) {
  const existing = await getRoutineByTemplate(userId, template);
  if (!enabled) {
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
  const info = ROUTINE_TEMPLATE_INFO[template];
  await insertRoutine({
    userId,
    template,
    name: info.name,
    instruction: info.instruction,
    trigger: { kind: GITHUB_ROUTINES[template].kind, repos: [] },
    authority: {},
  });
  return NextResponse.json({ enabled: true });
}
