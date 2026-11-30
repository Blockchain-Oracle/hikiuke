/** The tools a run gets: always web and ask_owner; Gmail, Calendar, GitHub and any other app when connected. */

import type { ToolSet } from 'ai';
import type { RunContext } from '../context.ts';
import { appTools } from './apps.ts';
import { ASK_OWNER, askOwnerTool } from './ask-owner.ts';
import { browserTools } from './browser.ts';
import { calendarTools } from './calendar.ts';
import { callTools } from './calls.ts';
import { githubTools } from './github.ts';
import { gmailTools } from './gmail.ts';
import { paperTools } from './papers.ts';
import { threadTools } from './threads.ts';
import { uploadTools } from './uploads.ts';
import { webTools } from './web.ts';

export function buildTools(ctx: RunContext): ToolSet {
  return {
    ...webTools(ctx),
    ...paperTools(ctx),
    ...gmailTools(ctx),
    ...calendarTools(ctx),
    ...browserTools(ctx),
    ...githubTools(ctx),
    ...appTools(ctx),
    ...uploadTools(ctx),
    ...callTools(ctx),
    ...threadTools(ctx),
    [ASK_OWNER]: askOwnerTool,
  };
}
