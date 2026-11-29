/** The checks every new run passes before it is recorded: not stopped, a model, under today's limit. */

import 'server-only';

import { modelProvider } from '@hikiuke/agent/model';
import { getControls } from '@hikiuke/db/queries/controls';
import { getDailyUsage } from '@hikiuke/db/queries/owner';
import { apiError } from '../api.ts';

/** Returns an error response when a new run may not start, or null when it may. */
export async function refuseNewRun(userId: string): Promise<Response | null> {
  const [controls, usage] = await Promise.all([getControls(userId), getDailyUsage(userId)]);
  if (controls.stopped) {
    return apiError(409, 'stopped_everything', 'Everything is stopped. Resume to hand over a job.');
  }
  if (!modelProvider()) {
    return apiError(
      503,
      'no_model',
      'No model key is set on this server, so the agent cannot run.',
    );
  }
  if (usage.runs >= usage.runLimit) {
    return apiError(
      429,
      'daily_run_limit',
      `You have handed over ${usage.runLimit} jobs today, the daily limit.`,
    );
  }
  return null;
}

const SUMMARY_MAX_CHARS = 90;

/** The one line a run shows for what started it, from the owner's own words. */
export function summaryFromRequest(request: string): string {
  const firstLine = request.split('\n')[0] ?? request;
  return firstLine.length > SUMMARY_MAX_CHARS
    ? `${firstLine.slice(0, SUMMARY_MAX_CHARS - 1)}…`
    : firstLine;
}
