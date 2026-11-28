/** One run as the API and the Run page's first paint both return it. */

import 'server-only';

import { listRunApprovals } from '@hikiuke/db/queries/approvals';
import { listRunEvents } from '@hikiuke/db/queries/events';
import { listRunQuestions } from '@hikiuke/db/queries/questions';
import { listRunResults } from '@hikiuke/db/queries/results';
import { getRoutine } from '@hikiuke/db/queries/routines';
import { getRun } from '@hikiuke/db/queries/runs';
import { approvalView, questionView, runView } from './views.ts';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function loadRunDetail(userId: string, runId: string) {
  if (!UUID_PATTERN.test(runId)) return null;
  const run = await getRun(userId, runId);
  if (!run) return null;
  const [events, approvals, questions, results, routine] = await Promise.all([
    listRunEvents(userId, run.id),
    listRunApprovals(run.id),
    listRunQuestions(run.id),
    listRunResults(run.id),
    run.routineId ? getRoutine(userId, run.routineId) : null,
  ]);
  return {
    run: { ...runView(run), routineName: routine?.name ?? null },
    events: events.map((e) => ({
      seq: e.seq,
      kind: e.kind,
      payload: e.payload,
      untrusted: e.untrusted,
      costMicros: e.costMicros,
      createdAt: e.createdAt,
    })),
    approvals: approvals.map(approvalView),
    questions: questions.map(questionView),
    results: results.map((r) => ({
      id: r.id,
      kind: r.kind,
      title: r.title,
      url: r.url,
      provider: r.provider,
      createdAt: r.createdAt,
    })),
  };
}
