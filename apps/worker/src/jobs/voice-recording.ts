/**
 * After a voice call (PLAN M6): ElevenLabs finishes processing it, then its recording is copied
 * into our storage and the call's note gets the recording and ElevenLabs' own transcript. The note
 * says when there is no recording, instead of waiting forever.
 */

import { getAgentNote, updateAgentNote } from '@hikiuke/db/queries/notes';
import { getConversation, getConversationAudio } from '@hikiuke/integrations/elevenlabs';
import { putObject } from '@hikiuke/integrations/storage';

export interface VoiceRecordingJob {
  readonly userId: string;
  readonly noteId: string;
  readonly conversationId: string;
}

export async function saveVoiceRecording(job: VoiceRecordingJob) {
  const note = await getAgentNote(job.userId, job.noteId);
  if (!note) return;
  const conversation = await getConversation(job.conversationId);
  if (!conversation) {
    await updateAgentNote(job.userId, note.id, {
      data: { ...note.data, recordingState: 'none' },
    });
    return;
  }
  // Still processing: throw so pg-boss tries again a little later.
  if (conversation.status !== 'done' && conversation.status !== 'failed') {
    throw new Error(`Conversation ${job.conversationId} is ${conversation.status}`);
  }
  const transcript = conversation.transcript.map((t) => ({
    role: t.role === 'user' ? 'owner' : 'agent',
    text: t.message,
    seconds: t.seconds,
  }));
  const audio = conversation.hasAudio ? await getConversationAudio(job.conversationId) : null;
  let recordingKey: string | null = null;
  if (audio) {
    recordingKey = `voice/${job.userId}/${job.conversationId}.mp3`;
    await putObject(recordingKey, audio.bytes, audio.contentType);
  }
  await updateAgentNote(job.userId, note.id, {
    data: {
      ...note.data,
      transcript: transcript.length ? transcript : note.data.transcript,
      seconds: conversation.durationSecs ?? note.data.seconds,
      recordingKey,
      recordingState: recordingKey ? 'saved' : 'none',
    },
  });
}
