/**
 * Scheduled phone calls (core/calls.ts). call.place dials the owner's own number at the time they
 * confirmed; call.after waits for ElevenLabs to finish the call, then either marks it missed or
 * saves it like any call (note, recording, transcript) and starts the jobs asked for on it.
 */

import { jobsFromCall } from '@hikiuke/agent/calls/jobs-from-call';
import { CALLS_PER_DAY } from '@hikiuke/core/calls';
import { QUEUES } from '@hikiuke/core/queues';
import { callVoice } from '@hikiuke/core/voices';
import {
  countCallsPlacedSince,
  getScheduledCallById,
  updateScheduledCall,
} from '@hikiuke/db/queries/calls';
import { getControls } from '@hikiuke/db/queries/controls';
import { insertAgentNote } from '@hikiuke/db/queries/notes';
import { getOwner } from '@hikiuke/db/queries/owner';
import { createRun } from '@hikiuke/db/queries/runs';
import { getSettings } from '@hikiuke/db/queries/settings';
import { enqueueAdvance } from '@hikiuke/db/queue';
import {
  getConversation,
  isPhoneCallConfigured,
  placePhoneCall,
} from '@hikiuke/integrations/elevenlabs';
import type { PgBoss } from 'pg-boss';
import { notify } from '../notify.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
/** ElevenLabs needs a moment after the call ends; call.after retries until it's processed. */
const AFTER_CALL_FIRST_CHECK_S = 60;
const RECORDING_FIRST_TRY_S = 10;
const SECONDS_PER_MINUTE = 60;
const TITLE_MAX_CHARS = 80;

const MISSED: Record<string, string> = {
  no_answer: 'No answer',
  busy: 'The line was busy',
  voicemail: 'It went to voicemail, so it hung up',
  failed: "The call didn't go through",
};

export interface PlaceCallJob {
  readonly callId: string;
  readonly version: number;
}

export interface AfterCallJob {
  readonly callId: string;
}

async function fail(callId: string, outcome: string) {
  await updateScheduledCall(callId, { status: 'failed', outcome });
}

export async function placeScheduledCall(job: PlaceCallJob, boss: PgBoss): Promise<void> {
  const call = await getScheduledCallById(job.callId);
  // Cancelled, already rung, or moved to another time since this was queued.
  if (call?.status !== 'scheduled' || call.version !== job.version) return;

  if ((await getControls(call.userId)).stopped) {
    return fail(call.id, "Stop everything was on, so it didn't call.");
  }
  if (!isPhoneCallConfigured()) {
    return fail(call.id, "Phone calls aren't switched on for this server yet.");
  }
  const [settings, owner] = await Promise.all([getSettings(call.userId), getOwner(call.userId)]);
  if (!settings?.phoneNumber) {
    return fail(call.id, 'There was no number to call. Add yours in Settings › Calls.');
  }
  const placed = await countCallsPlacedSince(call.userId, new Date(Date.now() - DAY_MS));
  if (placed >= CALLS_PER_DAY) {
    return fail(call.id, `It already called you ${CALLS_PER_DAY} times today, the most it will.`);
  }

  try {
    const { conversationId } = await placePhoneCall({
      to: settings.phoneNumber,
      firstName: owner?.name.split(' ')[0] ?? 'there',
      topic: call.topic,
      voiceId: callVoice(settings.callVoice).id,
    });
    await updateScheduledCall(call.id, { status: 'calling', conversationId });
    await boss.send(QUEUES.afterCall, { callId: call.id } satisfies AfterCallJob, {
      startAfter: AFTER_CALL_FIRST_CHECK_S,
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'the phone line refused it';
    console.warn('[call] place failed', reason);
    await fail(call.id, `The phone line refused the call: ${reason.slice(0, 160)}`);
  }
}

export async function afterScheduledCall(job: AfterCallJob, boss: PgBoss): Promise<void> {
  const call = await getScheduledCallById(job.callId);
  if (!call?.conversationId || call.status !== 'calling') return;
  const conversation = await getConversation(call.conversationId);
  if (!conversation) return fail(call.id, "The call's record wasn't found.");
  // Still ringing, talking or processing: throw so pg-boss looks again shortly.
  if (conversation.status !== 'done' && conversation.status !== 'failed') {
    throw new Error(`Call ${call.conversationId} is ${conversation.status}`);
  }

  const transcript = conversation.transcript.map((t) => ({
    role: t.role === 'user' ? ('owner' as const) : ('agent' as const),
    text: t.message,
    seconds: t.seconds,
  }));
  const answered =
    conversation.callResult === 'answered' ||
    (conversation.callResult === null && transcript.some((t) => t.role === 'owner'));
  if (!answered) {
    await updateScheduledCall(call.id, {
      status: 'missed',
      outcome: MISSED[conversation.callResult ?? 'no_answer'] ?? MISSED.no_answer,
    });
    await notify({
      userId: call.userId,
      kind: 'reminder',
      tag: `call-${call.id}`,
      title: 'Missed call from Hikiuke',
      body: `About ${call.topic}. Open the app to call again.`,
      url: call.threadId ? `/t/${call.threadId}` : '/home',
    });
    return;
  }

  // Jobs asked for on the call start now, like the in-app call's create_job.
  const opened: Array<{ threadId: string | null; title: string }> = [];
  const asked = await jobsFromCall(transcript).catch(() => []);
  for (const job of asked) {
    const run = await createRun({
      userId: call.userId,
      source: 'voice',
      request: job.request,
      triggerSummary: job.title.slice(0, TITLE_MAX_CHARS),
    });
    await enqueueAdvance(boss, run.id);
    opened.push({ threadId: run.threadId, title: job.title });
  }

  const seconds = conversation.durationSecs ?? 0;
  const length =
    seconds < SECONDS_PER_MINUTE
      ? 'under a minute'
      : `${Math.round(seconds / SECONDS_PER_MINUTE)} min`;
  const jobs =
    opened.length === 0
      ? 'No jobs opened.'
      : `Opened ${opened.length === 1 ? 'a thread' : `${opened.length} threads`}: ${opened.map((o) => o.title).join('; ')}.`;
  const note = await insertAgentNote({
    userId: call.userId,
    kind: 'call',
    body: `Phone call with you about ${call.topic} · ${length}. ${jobs}`,
    data: {
      seconds,
      transcript,
      opened,
      phone: true,
      scheduledCallId: call.id,
      conversationId: call.conversationId,
      recordingState: 'pending',
    },
  });
  await updateScheduledCall(call.id, { status: 'done', noteId: note.id });
  await boss.send(
    QUEUES.voiceRecording,
    { userId: call.userId, noteId: note.id, conversationId: call.conversationId },
    { startAfter: RECORDING_FIRST_TRY_S },
  );
}
