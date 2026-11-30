/**
 * One turn of a voice call with your agent (messenger.md §11, PLAN M6/S09b). Claude answers in a
 * sentence or two, the way a person talks. It has exactly two tools: open a job (which gets its own
 * thread) and say what's going on. Decisions, sends and payments are never made by voice; they
 * wait in the app as Receipts.
 */

import { generateText, isStepCount, tool } from 'ai';
import { z } from 'zod';
import { costMicros, getModel } from './model.ts';

const MAX_REPLY_TOKENS = 300;
const VOICE_STEPS = 3;
const HISTORY_TURNS = 12;

export interface VoiceTurnInput {
  readonly ownerName: string;
  readonly history: ReadonlyArray<{ role: 'owner' | 'agent'; text: string }>;
  readonly text: string;
  /** Opens a job in its own thread; returns its title, or why it couldn't. */
  readonly createJob: (
    request: string,
  ) => Promise<{ ok: true; title: string } | { ok: false; reason: string }>;
  /** A short spoken status: what's working, what waits on the owner. */
  readonly status: () => Promise<string>;
}

export interface VoiceTurnResult {
  readonly reply: string;
  readonly jobs: ReadonlyArray<{ title: string }>;
  readonly costMicros: number;
}

const INSTRUCTIONS = (ownerName: string) =>
  `You are Hikiuke, ${ownerName}'s personal agent, on a voice call with them. Speak naturally and briefly: one or two short sentences, no lists, no markdown, no emoji.
When they hand you a job, call create_job with their request in their own words, then say what you understood in a few words, say it has its own thread where the result will appear and that you'll ping them if you need them, and ask "Anything else?".
If they ask what's going on, call get_status and say it in a sentence.
You cannot approve, send, pay or delete anything on a call; those always wait for them in the app. Say so if asked.
If they say goodbye or that's all, say a short goodbye.`;

export async function voiceTurn(input: VoiceTurnInput): Promise<VoiceTurnResult> {
  const jobs: Array<{ title: string }> = [];
  const model = getModel('loop');
  const result = await generateText({
    model: model.model,
    instructions: INSTRUCTIONS(input.ownerName),
    messages: [
      ...input.history.slice(-HISTORY_TURNS).map((turn) => ({
        role: turn.role === 'owner' ? ('user' as const) : ('assistant' as const),
        content: turn.text,
      })),
      { role: 'user' as const, content: input.text },
    ],
    tools: {
      create_job: tool({
        description: 'Hand a job to the agent. It opens its own thread and runs in the background.',
        inputSchema: z.object({
          request: z.string().min(3).describe("The owner's request, in their own words."),
        }),
        execute: async ({ request }) => {
          const created = await input.createJob(request);
          if (!created.ok) return `Couldn't start it: ${created.reason}`;
          jobs.push({ title: created.title });
          return `Started. Its thread is called "${created.title}".`;
        },
      }),
      get_status: tool({
        description: "What's working right now and what waits on the owner.",
        inputSchema: z.object({}),
        execute: async () => input.status(),
      }),
    },
    stopWhen: isStepCount(VOICE_STEPS),
    maxOutputTokens: MAX_REPLY_TOKENS,
  });
  return {
    reply: result.text.trim() || 'Sorry, could you say that again?',
    jobs,
    costMicros: costMicros('loop', result.totalUsage, result.providerMetadata),
  };
}
