/** The tools a run gets: always web and ask_owner; Gmail when the owner has connected it. */

import type { ToolSet } from 'ai';
import type { RunContext } from '../context.ts';
import { ASK_OWNER, askOwnerTool } from './ask-owner.ts';
import { gmailTools } from './gmail.ts';
import { webTools } from './web.ts';

export function buildTools(ctx: RunContext): ToolSet {
  return {
    ...webTools(ctx),
    ...gmailTools(ctx),
    [ASK_OWNER]: askOwnerTool,
  };
}
