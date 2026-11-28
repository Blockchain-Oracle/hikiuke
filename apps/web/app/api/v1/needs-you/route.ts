import { listApprovalsForUser, listDecidedApprovalsForUser } from '@hikiuke/db/queries/approvals';
import { listOpenNotices } from '@hikiuke/db/queries/notices';
import { listOpenQuestionsForUser } from '@hikiuke/db/queries/questions';
import { NextResponse } from 'next/server';
import { withUser } from '@/lib/api';
import { approvalView, questionView } from '@/lib/server/views';

const HISTORY_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export const GET = withUser(async ({ userId }) => {
  const since = new Date(Date.now() - HISTORY_DAYS * DAY_MS);
  const [waiting, questions, notices, decided] = await Promise.all([
    listApprovalsForUser(userId, ['pending']),
    listOpenQuestionsForUser(userId),
    listOpenNotices(userId),
    listDecidedApprovalsForUser(userId, since),
  ]);
  const withRun = (rows: typeof decided) =>
    rows.map((r) => ({ ...approvalView(r.approval), run: r.run }));
  return NextResponse.json({
    waiting: waiting.map((r) => ({
      ...approvalView(r.approval),
      run: { id: r.run.id, triggerSummary: r.run.triggerSummary },
    })),
    questions: questions.map((r) => ({ ...questionView(r.question), run: r.run })),
    notices: notices.map((n) => ({
      id: n.id,
      runId: n.runId,
      kind: n.kind,
      title: n.title,
      body: n.body,
      createdAt: n.createdAt,
    })),
    // Rule-approved actions are history too, but they were never the owner's decision.
    handled: withRun(
      decided.filter((r) => r.approval.status !== 'expired' && r.approval.decidedOn !== 'rule'),
    ),
    expired: withRun(decided.filter((r) => r.approval.status === 'expired')),
  });
});
