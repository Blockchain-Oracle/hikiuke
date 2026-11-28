/** Gathers live facts for an action and runs the policy gate on them. */

import { decide, type PolicyDecision } from '@hikiuke/core/policy';
import type { RunContext } from '../context.ts';
import type { ActionSpec } from './spec.ts';

const FLAGGED_RUN_REASON =
  'Something I read in this job tried to instruct me, so I am asking before acting.';

export async function decideAction<Input>(
  spec: ActionSpec<Input>,
  input: Input,
  ctx: RunContext,
): Promise<PolicyDecision> {
  const [facts, stopped] = await Promise.all([spec.facts(input, ctx), ctx.isStopped()]);
  const decision = decide({
    kind: spec.kind,
    authority: ctx.authority[spec.kind],
    stopped,
    ...facts,
  });
  // Sticky taint: once a run has read content that tried to steer it, nothing happens alone.
  if (decision.outcome === 'alone' && ctx.hasFlaggedContent()) {
    return { outcome: 'ask', reason: FLAGGED_RUN_REASON };
  }
  return decision;
}
