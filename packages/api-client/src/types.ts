/** Response shapes of /api/v1. Plain data, safe to import in any client. */

export interface Summary {
  running: number;
  needsYou: number;
  stopped: boolean;
}

export interface StopResult {
  stoppedAt: string;
  routinesPaused: number;
}

export interface ResumeResult {
  routinesResumed: number;
}
