/** Threads as the API and the first paint return them (messenger.md §4–§5). */

import 'server-only';

import { ATTACHMENTS_ONLY_TEXT } from '@hikiuke/core/attachments';
import { maskPhoneNumber } from '@hikiuke/core/calls';
import type { RunSource, RunStatus } from '@hikiuke/core/runs';
import { threadAvatarFor } from '@hikiuke/core/threads';
import { listThreadCalls } from '@hikiuke/db/queries/calls';
import type { AgentNoteRow } from '@hikiuke/db/queries/notes';
import { listAgentNotes, listRunNotes } from '@hikiuke/db/queries/notes';
import { listRunNotices } from '@hikiuke/db/queries/notices';
import { getRoutine } from '@hikiuke/db/queries/routines';
import { getSettings } from '@hikiuke/db/queries/settings';
import { getThread, listThreadRuns, type ThreadListRow } from '@hikiuke/db/queries/threads';
import { loadRunDetail } from './run-detail.ts';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AGENT_THREAD_EMPTY = "Hand me anything. I'll open a thread for it and post there.";
const PREVIEW_MAX_CHARS = 140;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

function firstLine(text: string): string {
  const line =
    text
      .replace(/[#*_`>]/g, '')
      .split('\n')
      .find((l) => l.trim()) ?? text;
  return line.trim().slice(0, PREVIEW_MAX_CHARS);
}

/** The owner's words in a preview; a message of only files reads as what it was. */
function ownerLine(text: string): string {
  const line = firstLine(text);
  return line === ATTACHMENTS_ONLY_TEXT ? 'Sent a photo or file' : line;
}

function plural(n: number, one: string, many: string) {
  return n === 1 ? one : `${n} ${many}`;
}

function previewFor(row: ThreadListRow): { actor: 'agent' | 'you' | 'system'; text: string } {
  if (row.kind === 'agent') {
    return {
      actor: 'agent',
      text: row.latestNote ? ownerLine(row.latestNote) : AGENT_THREAD_EMPTY,
    };
  }
  if (row.waiting > 0) {
    return {
      actor: 'system',
      text: `Needs you: ${plural(row.waiting, 'one decision', 'decisions')}`,
    };
  }
  if (row.active > 0) {
    return { actor: 'agent', text: row.latestStep ? firstLine(row.latestStep) : 'Starting' };
  }
  switch (row.runStatus) {
    case null:
      return {
        actor: 'system',
        text:
          row.kind !== 'routine'
            ? 'Nothing has run here yet'
            : row.routineId
              ? 'Always on. Each new item opens its own thread.'
              : 'Its routine was deleted, so nothing new arrives here.',
      };
    case 'succeeded':
    case 'partly_done':
      return { actor: 'agent', text: row.runSummary ? firstLine(row.runSummary) : 'Done' };
    case 'stopped':
      return {
        actor: 'system',
        text: `Stopped${row.runStopReason ? `: ${row.runStopReason}` : ''}`,
      };
    case 'failed':
      return {
        actor: 'system',
        text: `Couldn't finish${row.runStopReason ? `: ${firstLine(row.runStopReason)}` : ''}`,
      };
    default:
      return { actor: 'you', text: ownerLine(row.runRequest ?? row.title) };
  }
}

export function threadListView(row: ThreadListRow) {
  const lastActivityAt = new Date(row.lastActivityAt);
  const lastReadAt = row.lastReadAt ? new Date(row.lastReadAt) : null;
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    // Threads from before avatars existed say 'job'; read the work itself to pick a better face.
    avatar:
      row.avatar === 'job'
        ? threadAvatarFor(`${row.title} ${row.runRequest ?? ''}`, row.runSource ?? undefined)
        : row.avatar,
    routineId: row.routineId,
    pinned: row.pinnedAt !== null,
    muted: row.muted,
    archived: row.archivedAt !== null,
    lastActivityAt: lastActivityAt.toISOString(),
    // The agent thread and a routine channel with nothing in it have nothing to read.
    unread:
      row.kind !== 'agent' &&
      !(row.kind === 'routine' && row.runCount === 0) &&
      (!lastReadAt || lastActivityAt > lastReadAt),
    waiting: row.waiting,
    active: row.active,
    runCount: row.runCount,
    latestRun:
      row.runId && row.runStatus && row.runCreatedAt
        ? {
            id: row.runId,
            status: row.runStatus as RunStatus,
            source: row.runSource as RunSource,
            createdAt: new Date(row.runCreatedAt).toISOString(),
            endedAt: row.runEndedAt ? new Date(row.runEndedAt).toISOString() : null,
          }
        : null,
    preview: previewFor(row),
  };
}

export function agentNoteView(n: AgentNoteRow) {
  return {
    id: n.id,
    kind: n.kind,
    body: n.body,
    data: n.data,
    runId: n.runId,
    threadId: n.threadId,
    doneAt: n.doneAt,
    createdAt: n.createdAt,
  };
}

export async function loadThreadDetail(userId: string, threadId: string) {
  if (!isUuid(threadId)) return null;
  const thread = await getThread(userId, threadId);
  if (!thread) return null;
  const [runRows, notes, routine, calls, settings] = await Promise.all([
    listThreadRuns(userId, thread.id),
    thread.kind === 'agent' ? listAgentNotes(userId) : Promise.resolve([]),
    thread.routineId ? getRoutine(userId, thread.routineId) : Promise.resolve(null),
    listThreadCalls(userId, thread.id),
    getSettings(userId),
  ]);
  const phone = settings?.phoneNumber ? maskPhoneNumber(settings.phoneNumber) : null;
  const runs = await Promise.all(
    runRows.map(async (run) => {
      const [detail, notices, runNotes] = await Promise.all([
        loadRunDetail(userId, run.id),
        listRunNotices(run.id),
        listRunNotes(run.id),
      ]);
      if (!detail) return null;
      return {
        ...detail,
        notices: notices.map((n) => ({
          id: n.id,
          runId: n.runId,
          kind: n.kind,
          title: n.title,
          body: n.body,
          createdAt: n.createdAt,
        })),
        notes: runNotes.map((n) => ({
          id: n.id,
          text: n.text,
          deliveredAt: n.deliveredAt,
          createdAt: n.createdAt,
        })),
      };
    }),
  );
  return {
    thread: {
      id: thread.id,
      kind: thread.kind,
      title: thread.title,
      avatar: thread.avatar,
      routineId: thread.routineId,
      routineName: routine?.name ?? null,
      pinned: thread.pinnedAt !== null,
      muted: thread.muted,
      archived: thread.archivedAt !== null,
      createdAt: thread.createdAt,
      lastReadAt: thread.lastReadAt,
    },
    runs: runs.filter((r) => r !== null),
    notes: notes.map(agentNoteView),
    calls: calls.map((c) => ({
      id: c.id,
      at: c.at.toISOString(),
      topic: c.topic,
      status: c.status,
      outcome: c.outcome,
      phone,
      noteId: c.noteId,
      createdAt: c.createdAt.toISOString(),
    })),
  };
}
