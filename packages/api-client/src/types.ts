/** Response shapes of /api/v1. Plain data, safe to import in any client. Dates are ISO strings. */

import type { ActionKind, ApprovalStatus } from '@hikiuke/core/actions';
import type { AccountProvider, ConnectionStatus } from '@hikiuke/core/providers';
import type { ReceiptPreview } from '@hikiuke/core/receipts';
import type { RunEventKind, RunSource, RunStatus } from '@hikiuke/core/runs';

export interface Summary {
  running: number;
  needsYou: number;
  stopped: boolean;
}

export interface StopResult {
  stoppedAt: string;
  routinesPaused: number;
  runsStopped: number;
  approvalsCancelled: number;
}

export interface ResumeResult {
  routinesResumed: number;
}

export interface RunListItem {
  id: string;
  source: RunSource;
  triggerSummary: string;
  status: RunStatus;
  costMicros: number;
  createdAt: string;
  endedAt: string | null;
}

export interface RunEventView {
  seq: number;
  kind: RunEventKind;
  payload: { text?: string; [key: string]: unknown };
  untrusted: boolean;
  costMicros: number;
  createdAt: string;
}

export interface ApprovalView {
  id: string;
  runId: string;
  status: ApprovalStatus;
  actionKind: ActionKind;
  preview: ReceiptPreview & { askReason?: string };
  actionHash: string;
  basis: string;
  expiresAt: string;
  decidedAt: string | null;
  decidedOn: string | null;
  deliveredAt: string | null;
  outcome: Record<string, unknown> | null;
  createdAt: string;
}

export interface QuestionView {
  id: string;
  runId: string;
  prompt: string;
  answer: string | null;
  status: 'open' | 'answered' | 'expired';
  createdAt: string;
}

export interface NoticeView {
  id: string;
  runId: string | null;
  kind: 'flagged_instruction' | 'reconnect' | 'failure' | 'digest';
  title: string;
  body: string;
  createdAt: string;
}

export interface ResultView {
  id: string;
  kind: string;
  title: string;
  url: string | null;
  provider: string | null;
  createdAt: string;
}

export interface RunDetail {
  run: {
    id: string;
    source: RunSource;
    request: string;
    triggerSummary: string;
    /** The routine that started it, if one did. */
    routineName: string | null;
    status: RunStatus;
    summary: string | null;
    stopReason: string | null;
    costMicros: number;
    stepCount: number;
    createdAt: string;
    startedAt: string | null;
    endedAt: string | null;
  };
  events: RunEventView[];
  approvals: ApprovalView[];
  questions: QuestionView[];
  results: ResultView[];
}

export interface RunRef {
  id: string;
  triggerSummary: string;
}

export interface NeedsYou {
  waiting: Array<ApprovalView & { run: RunRef }>;
  questions: Array<QuestionView & { run: RunRef }>;
  notices: NoticeView[];
  handled: Array<ApprovalView & { run: RunRef }>;
  expired: Array<ApprovalView & { run: RunRef }>;
}

export interface HandOverResult {
  run: { id: string; status: RunStatus };
}

export interface ConnectionView {
  id: string;
  provider: AccountProvider;
  accountLabel: string | null;
  status: ConnectionStatus;
  createdAt: string;
  /** Active routines that need this account; they pause if it is disconnected. */
  usedBy: Array<{ id: string; name: string }>;
  /** Where to change what the account shares, on the provider's own site (GitHub repositories). */
  manageUrl: string | null;
}

export type Decision = 'approve' | 'decline';
