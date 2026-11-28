/**
 * ask_owner has no execute function on purpose: calling it ends the step, the worker turns it into
 * a question in Needs you, and the answer comes back as this tool's result when the run resumes.
 */

import { tool } from 'ai';
import { z } from 'zod';

export const ASK_OWNER = 'ask_owner';

export const askOwnerTool = tool({
  description:
    'Ask your owner for something only they know. The run pauses until they answer. Use rarely.',
  inputSchema: z.object({
    question: z.string().min(5).describe('One clear question, in plain words.'),
  }),
});
