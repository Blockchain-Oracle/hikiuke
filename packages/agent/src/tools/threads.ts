/**
 * The agent opens its own threads (PLAN M9): when a job turns up separate work ("these three
 * papers each need a summary"), it starts each as a new job in its own thread, marked with where it
 * came from. A few per job, never after reading content that tried to instruct it, never from a
 * job it opened itself, and every new job keeps the normal approvals.
 */

import { openedFromLine } from '@hikiuke/core/runs';
import { countRunsOpenedFrom, createRun, getRun } from '@hikiuke/db/queries/runs';
import { type ToolSet, tool } from 'ai';
import { z } from 'zod';
import type { RunContext } from '../context.ts';
import { noteCall } from './steps.ts';

const THREADS_PER_RUN = 5;
const TITLE_MAX_CHARS = 80;
const REQUEST_MAX_CHARS = 2_000;

export function threadTools(ctx: RunContext): ToolSet {
  return {
    start_thread: tool({
      description: `Open a separate job in its own thread for work this job turned up that stands on its own (a follow-up the owner would want, one item of several). It runs in the background with the usual approvals. At most ${THREADS_PER_RUN} per job; not for the job you're doing now.`,
      inputSchema: z.object({
        request: z
          .string()
          .describe('The new job as a clear instruction, with every detail it needs.'),
        title: z.string().describe('Three to six words naming it.'),
      }),
      execute: async ({ request, title }) => {
        if (ctx.run.source === 'agent') {
          return 'A job you opened yourself cannot open more. Mention the idea in your summary instead.';
        }
        if (ctx.hasFlaggedContent()) {
          return 'Not allowed: this job read content that tried to instruct you, so it cannot start new jobs. Suggest it in your summary for the owner to decide.';
        }
        const opened = await countRunsOpenedFrom(ctx.run.userId, ctx.run.id);
        if (opened >= THREADS_PER_RUN) {
          return `You already opened ${THREADS_PER_RUN} threads from this job, the most allowed.`;
        }
        const parent = await getRun(ctx.run.userId, ctx.run.id);
        const name = title.trim().slice(0, TITLE_MAX_CHARS) || 'Follow-up';
        const run = await createRun({
          userId: ctx.run.userId,
          source: 'agent',
          request: `${openedFromLine(parent?.triggerSummary ?? 'another job', ctx.run.id)}\n\n${request.trim().slice(0, REQUEST_MAX_CHARS)}`,
          triggerSummary: name,
        });
        await ctx.enqueueRun(run.id);
        await noteCall(ctx, 'start_thread', `Opened a thread: ${name}`);
        return `Opened "${name}" in its own thread; it's running. Mention it in your summary.`;
      },
    }),
  };
}
