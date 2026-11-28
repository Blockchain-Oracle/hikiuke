/** The tools a run gets: always web and ask_owner; Gmail and Calendar when the owner connected them. */

import type { ToolSet } from 'ai';
import type { RunContext } from '../context.ts';
import { ASK_OWNER, askOwnerTool } from './ask-owner.ts';
import { browserTools } from './browser.ts';
import { calendarTools } from './calendar.ts';
import { gmailTools } from './gmail.ts';
import { webTools } from './web.ts';

export function buildTools(ctx: RunContext): ToolSet {
  return {
    ...webTools(ctx),
    ...gmailTools(ctx),
    ...calendarTools(ctx),
    ...browserTools(ctx),
    [ASK_OWNER]: askOwnerTool,
  };
}
