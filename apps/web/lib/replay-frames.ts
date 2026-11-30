/**
 * A browser job's recording as a list of pictures with what the agent did at each (messenger.md
 * §10). Plain data, so the server-rendered public replay and the client players share it.
 */

import type { RunEventView } from '@hikiuke/api-client/types';

export interface ReplayFrame {
  readonly seq: number;
  readonly key: string;
  readonly text: string;
  readonly url: string;
  readonly at: string;
}

export function replayFrames(events: RunEventView[]): ReplayFrame[] {
  return events
    .filter((e) => e.kind === 'session' && typeof e.payload.frame === 'string')
    .map((e) => ({
      seq: e.seq,
      key: e.payload.frame as string,
      text: e.payload.text ?? '',
      url: String(e.payload.url ?? ''),
      at: e.createdAt,
    }));
}
