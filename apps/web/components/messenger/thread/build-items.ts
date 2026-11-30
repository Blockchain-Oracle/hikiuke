/**
 * Turns a thread's runs into what the chat shows, in time order (messenger.md §5): the trigger or
 * your words, the agent's steps folded into one line, decisions, questions, flags, the live
 * browser, the recording, results, the closing words or why it stopped.
 */

import type {
  AgentNoteView,
  ApprovalView,
  NoticeView,
  QuestionView,
  ResultView,
  RunEventView,
  ScheduledCallView,
  ThreadDetail,
  ThreadRunView,
} from '@hikiuke/api-client/types';
import { type Attachment, ownerMessage, splitAttachments } from '@hikiuke/core/attachments';
import { isActiveRun, openedFromTitle } from '@hikiuke/core/runs';
import { sameDay } from '@/lib/format';
import { type ReplayFrame, replayFrames } from '@/lib/replay-frames';

export type ChatItem =
  | { type: 'day'; key: string; at: string }
  | { type: 'trigger'; key: string; at: string; text: string }
  | {
      type: 'owner';
      key: string;
      at: string;
      text: string;
      attachments: Attachment[];
      delivered: boolean;
    }
  | { type: 'agent'; key: string; at: string; text: string }
  | { type: 'steps'; key: string; at: string; run: ThreadRunView; events: RunEventView[] }
  | { type: 'approval'; key: string; at: string; approval: ApprovalView; run: ThreadRunView }
  | { type: 'question'; key: string; at: string; question: QuestionView; run: ThreadRunView }
  | { type: 'notice'; key: string; at: string; notice: NoticeView }
  | { type: 'live'; key: string; at: string; run: ThreadRunView }
  | { type: 'recording'; key: string; at: string; run: ThreadRunView; frames: ReplayFrame[] }
  | { type: 'result'; key: string; at: string; result: ResultView }
  | {
      type: 'system';
      key: string;
      at: string;
      text: string;
      tone: 'muted' | 'failed';
      retry?: ThreadRunView;
    }
  | { type: 'working'; key: string; at: string; run: ThreadRunView; text: string | null }
  | { type: 'handoff'; key: string; at: string; note: AgentNoteView }
  | { type: 'note'; key: string; at: string; note: AgentNoteView }
  | { type: 'call'; key: string; at: string; call: ScheduledCallView };

/** True when the browser for this run is open right now (opened and not yet closed). */
export function browserOpen(events: RunEventView[]): boolean {
  let open = false;
  for (const e of events) {
    if (e.kind !== 'session') continue;
    if (e.payload.status === 'opened') open = true;
    if (e.payload.status === 'closed') open = false;
  }
  return open;
}

function latestStepText(events: RunEventView[]): string | null {
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const e = events[i];
    if (!e) continue;
    const text = e.payload.text;
    if (typeof text !== 'string' || !text) continue;
    if (e.kind === 'decided' && (text.startsWith('Next:') || text === 'Thinking')) continue;
    if (e.kind === 'called' || e.kind === 'decided' || e.kind === 'session') return text;
  }
  return null;
}

/** What started a run, for the chip at its top; a job the agent opened names its parent. */
function triggerText(run: ThreadRunView): string {
  const parent = run.run.source === 'agent' ? openedFromTitle(run.run.request) : null;
  return parent ? `Opened by Hikiuke from "${parent}"` : run.run.triggerSummary;
}

function runItems(run: ThreadRunView): ChatItem[] {
  const items: ChatItem[] = [];
  const start = run.run.createdAt;
  if (run.run.source === 'hand_over' || run.run.source === 'voice') {
    items.push({
      type: 'owner',
      key: `${run.run.id}-ask`,
      at: start,
      ...ownerMessage(run.run.request),
      delivered: run.run.status !== 'queued',
    });
  } else {
    items.push({
      type: 'trigger',
      key: `${run.run.id}-trigger`,
      at: start,
      text: triggerText(run),
    });
  }

  const timeline = run.events.filter(
    (e) => e.kind !== 'status' || e.payload.status !== 'succeeded',
  );
  if (timeline.length > 0) {
    items.push({
      type: 'steps',
      key: `${run.run.id}-steps`,
      at: timeline[0]?.createdAt ?? start,
      run,
      events: run.events,
    });
  }

  for (const note of run.notes) {
    items.push({
      type: 'owner',
      key: `note-${note.id}`,
      at: note.createdAt,
      ...splitAttachments(note.text),
      delivered: note.deliveredAt !== null,
    });
  }
  for (const approval of run.approvals) {
    items.push({
      type: 'approval',
      key: `approval-${approval.id}`,
      at: approval.createdAt,
      approval,
      run,
    });
  }
  for (const question of run.questions) {
    items.push({
      type: 'question',
      key: `question-${question.id}`,
      at: question.createdAt,
      question,
      run,
    });
  }
  for (const notice of run.notices) {
    if (notice.kind === 'failure') continue; // The closing line says why it stopped.
    items.push({ type: 'notice', key: `notice-${notice.id}`, at: notice.createdAt, notice });
  }

  const active = isActiveRun(run.run.status) || run.run.status === 'stopping';
  if (active && browserOpen(run.events)) {
    items.push({ type: 'live', key: `${run.run.id}-live`, at: new Date().toISOString(), run });
  }
  const frames = replayFrames(run.events);
  if (!active && frames.length > 0) {
    items.push({
      type: 'recording',
      key: `${run.run.id}-recording`,
      at: run.run.endedAt ?? start,
      run,
      frames,
    });
  }
  for (const result of run.results) {
    items.push({ type: 'result', key: `result-${result.id}`, at: result.createdAt, result });
  }

  const end = run.run.endedAt ?? start;
  switch (run.run.status) {
    case 'succeeded':
    case 'partly_done':
      if (run.run.summary) {
        items.push({ type: 'agent', key: `${run.run.id}-summary`, at: end, text: run.run.summary });
      }
      break;
    case 'stopped':
      items.push({
        type: 'system',
        key: `${run.run.id}-stopped`,
        at: end,
        text: `Stopped${run.run.stopReason ? ` (${run.run.stopReason})` : ''}. Nothing is waiting to run.`,
        tone: 'muted',
        retry: run,
      });
      break;
    case 'failed':
      items.push({
        type: 'system',
        key: `${run.run.id}-failed`,
        at: end,
        text: `Couldn't finish: ${run.run.stopReason ?? 'something went wrong.'}`,
        tone: 'failed',
        retry: run,
      });
      break;
    default:
      if (active && run.run.status !== 'waiting_on_you') {
        items.push({
          type: 'working',
          key: `${run.run.id}-working`,
          at: new Date().toISOString(),
          run,
          text: latestStepText(run.events),
        });
      }
  }
  return items;
}

function noteItems(notes: AgentNoteView[]): ChatItem[] {
  return notes.map((note) =>
    note.kind === 'handoff'
      ? { type: 'handoff', key: `note-${note.id}`, at: note.createdAt, note }
      : { type: 'note', key: `note-${note.id}`, at: note.createdAt, note },
  );
}

/** The whole chat, with a day chip wherever the day changes. */
export function buildItems(detail: ThreadDetail, timeZone?: string): ChatItem[] {
  const calls: ChatItem[] = detail.calls.map((call) => ({
    type: 'call',
    key: `call-${call.id}`,
    at: call.createdAt,
    call,
  }));
  const items = [
    ...(detail.thread.kind === 'agent' ? noteItems(detail.notes) : detail.runs.flatMap(runItems)),
    ...calls,
  ];
  // Runs are already in order; inside a run, order by time so decisions sit where they happened.
  const sorted = stableSortByRun(items);
  const withDays: ChatItem[] = [];
  let previous: string | null = null;
  for (const item of sorted) {
    if (!previous || !sameDay(previous, item.at, timeZone)) {
      withDays.push({ type: 'day', key: `day-${item.key}`, at: item.at });
    }
    previous = item.at;
    withDays.push(item);
  }
  return withDays;
}

/** Sorts by time but keeps the closing items of a run (working, summary) after its others. */
function stableSortByRun(items: ChatItem[]): ChatItem[] {
  const closing = new Set(['working', 'live']);
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const ta = closing.has(a.item.type) ? Number.MAX_SAFE_INTEGER : new Date(a.item.at).getTime();
      const tb = closing.has(b.item.type) ? Number.MAX_SAFE_INTEGER : new Date(b.item.at).getTime();
      return ta - tb || a.index - b.index;
    })
    .map(({ item }) => item);
}
