/** Builds the agent for one run: Claude, the run's tools, our policy as the approval hook. */

import { RUN_ADVANCE_STEPS_PER_JOB } from '@hikiuke/core/constants';
import { isStepCount, ToolLoopAgent } from 'ai';
import type { RunContext } from './context.ts';
import { approvalSecret } from './hash.ts';
import { buildInstructions } from './instructions.ts';
import { getModel } from './model.ts';
import { approvalPolicy } from './policy.ts';
import { buildTools } from './tools/registry.ts';

const MAX_OUTPUT_TOKENS = 8_000;

export function buildAgent(ctx: RunContext) {
  const loop = getModel('loop');
  return new ToolLoopAgent({
    model: loop.model,
    instructions: buildInstructions(ctx),
    tools: buildTools(ctx),
    toolApproval: approvalPolicy(ctx),
    experimental_toolApprovalSecret: approvalSecret(),
    // One job advances a bounded number of steps, then checkpoints and re-enqueues itself.
    stopWhen: isStepCount(RUN_ADVANCE_STEPS_PER_JOB),
    maxOutputTokens: MAX_OUTPUT_TOKENS,
  });
}

export type RunAgent = ReturnType<typeof buildAgent>;
