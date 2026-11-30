/** Response shapes of /api/v1. Plain data, safe to import in any client. Dates are ISO strings. */

import type { ActionKind, ApprovalStatus } from '@hikiuke/core/actions';
import type { ScheduledCallStatus } from '@hikiuke/core/calls';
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

export type ThreadKindView = 'agent' | 'job' | 'routine';

/** One row of the thread list (messenger.md §4). */
export interface ThreadListItem {
  id: string;
  kind: ThreadKindView;
  title: string;
  avatar: string;
  routineId: string | null;
  pinned: boolean;
  muted: boolean;
  archived: boolean;
  lastActivityAt: string;
  unread: boolean;
  /** Decisions and questions waiting on the owner. */
  waiting: number;
  /** Runs still working. */
  active: number;
  runCount: number;
  latestRun: {
    id: string;
    status: RunStatus;
    source: RunSource;
    createdAt: string;
    endedAt: string | null;
  } | null;
  /** The latest thing in plain words, with who it came from. */
  preview: { actor: 'agent' | 'you' | 'system'; text: string };
}

export interface AgentNoteView {
  id: string;
  kind: 'welcome' | 'brief' | 'filed' | 'suggestion' | 'handoff' | 'result' | 'tell' | 'call';
  body: string;
  data: Record<string, unknown>;
  runId: string | null;
  threadId: string | null;
  doneAt: string | null;
  createdAt: string;
}

export interface RunNoteView {
  id: string;
  text: string;
  deliveredAt: string | null;
  createdAt: string;
}

/** A run inside a thread: the run detail plus its notices and the owner's notes to it. */
export interface ThreadRunView extends RunDetail {
  notices: NoticeView[];
  notes: RunNoteView[];
}

export interface ThreadDetail {
  thread: {
    id: string;
    kind: ThreadKindView;
    title: string;
    avatar: string;
    routineId: string | null;
    routineName: string | null;
    pinned: boolean;
    muted: boolean;
    archived: boolean;
    createdAt: string;
    lastReadAt: string | null;
  };
  runs: ThreadRunView[];
  /** The agent thread's own notes; empty for other threads. */
  notes: AgentNoteView[];
  /** Phone calls asked for in this thread (scheduled, done, missed…), oldest first. */
  calls: ScheduledCallView[];
}

/** A phone call the owner asked for at a time (core/calls.ts). */
export interface ScheduledCallView {
  id: string;
  at: string;
  topic: string;
  status: ScheduledCallStatus;
  outcome: string | null;
  /** The owner's number, masked; null until they add one. */
  phone: string | null;
  /** The agent-thread note holding the recording and transcript, once it's done. */
  noteId: string | null;
  createdAt: string;
}

export interface ThreadMessageResult {
  /** What happened to the message: a new job, a follow-up run, or a note to a working run. */
  outcome: 'new_job' | 'follow_up' | 'note';
  threadId: string;
  runId: string;
}

/** The Today rail's data (messenger.md §6). */
export interface TodayView {
  timeZone: string;
  calendar: {
    connected: boolean;
    ok: boolean;
    events: Array<{
      id: string;
      title: string;
      start: string;
      end: string;
      link: string | null;
      allDay: boolean;
    }>;
  };
  schedule: Array<{ id: string; name: string; at: string }>;
  watching: Array<{ id: string; name: string }>;
  outcomes: {
    counts: Record<string, number>;
    done: Array<{
      runId: string;
      threadId: string | null;
      title: string;
      avatar: string;
      summary: string | null;
      endedAt: string | null;
    }>;
  };
  filed: Record<string, number>;
}

/** A photo or file uploaded with POST /api/v1/uploads, attached to a message. */
export type { Attachment as MessageAttachment } from '@hikiuke/core/attachments';
