/** The numbers in the header's pulse pill and the Needs you badge. */

import type { RunStatus } from '@hikiuke/core/runs';
import { and, count, eq, inArray } from 'drizzle-orm';
import { db } from '../client.ts';
import { approvals, notices, questions, runs } from '../schema.ts';
import { getControls } from './controls.ts';

export interface Summary {
  running: number;
  needsYou: number;
  stopped: boolean;
}

/** "Running" means working right now; a run waiting on you counts under Needs you instead. */
const WORKING: readonly RunStatus[] = ['queued', 'running', 'stopping'];

export async function getSummary(userId: string): Promise<Summary> {
  const [[running], [pendingApprovals], [openQuestions], [openNotices], controls] =
    await Promise.all([
      db
        .select({ n: count() })
        .from(runs)
        .where(and(eq(runs.userId, userId), inArray(runs.status, [...WORKING]))),
      db
        .select({ n: count() })
        .from(approvals)
        .where(and(eq(approvals.userId, userId), eq(approvals.status, 'pending'))),
      db
        .select({ n: count() })
        .from(questions)
        .where(and(eq(questions.userId, userId), eq(questions.status, 'open'))),
      db
        .select({ n: count() })
        .from(notices)
        .where(and(eq(notices.userId, userId), eq(notices.status, 'open'))),
      getControls(userId),
    ]);

  return {
    running: running?.n ?? 0,
    needsYou: (pendingApprovals?.n ?? 0) + (openQuestions?.n ?? 0) + (openNotices?.n ?? 0),
    stopped: controls.stopped,
  };
}
