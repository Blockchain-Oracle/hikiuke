/**
 * What a voice call looks like to the call window, whichever engine runs it (ElevenLabs Agents
 * when the server has a key, the browser's own speech otherwise).
 */

export type CallState =
  /** Asking for the microphone, connecting, or ringing until the agent answers. */
  | 'starting'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'ended'
  /** It never connected, or dropped: the window says why and offers Try again. */
  | 'failed'
  | 'unsupported';

export interface CallLine {
  role: 'owner' | 'agent';
  text: string;
}

/** A job the agent opened during the call; it has its own thread. */
export interface CallJob {
  threadId: string | null;
  title: string;
}

/** One entry in the call's running transcript: something said, or a job opened. */
/** One look at the owner's shared screen: the still it took, what was asked, what it saw. */
export interface CallLook {
  thumb: string;
  question: string;
  answer: string;
}

export type CallEntry =
  | { kind: 'line'; line: CallLine }
  | { kind: 'job'; job: CallJob }
  | { kind: 'look'; look: CallLook };

export interface CallSnapshot {
  state: CallState;
  entries: CallEntry[];
  /** Words the browser engine heard but hasn't finalised. */
  interim: string;
  startedAt: number | null;
  failure: string | null;
}

export const EMPTY_SNAPSHOT: CallSnapshot = {
  state: 'starting',
  entries: [],
  interim: '',
  startedAt: null,
  failure: null,
};

/** What the engine hands back when the call is over, for the note in the agent thread. */
export interface CallSummary {
  seconds: number;
  lines: CallLine[];
  jobs: CallJob[];
  /** ElevenLabs' id for the call, so the recording can be fetched once it's processed. */
  conversationId: string | null;
}

/** Live controls the window needs from the engine. */
export interface CallEngineHandle {
  hangUp: () => void;
  /** 0–1 loudness of you and of the agent, read every frame for the meters. */
  levels: () => { input: number; output: number };
}

export function linesOf(entries: readonly CallEntry[]): CallLine[] {
  return entries.flatMap((e) => (e.kind === 'line' ? [e.line] : []));
}

export function jobsOf(entries: readonly CallEntry[]): CallJob[] {
  return entries.flatMap((e) => (e.kind === 'job' ? [e.job] : []));
}

/** ElevenLabs' expressive voices put tags like "[happy]" in the text; captions drop them. */
export function spokenText(text: string): string {
  return text
    .replace(/\[[a-z][a-z ]{0,30}\]\s*/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}
