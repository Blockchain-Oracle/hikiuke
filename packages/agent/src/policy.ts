/**
 * The AI SDK approval hook, backed by our policy gate. Called when the model proposes a tool call
 * and again before an approved call runs on continuation, so a Stop in between still wins.
 */

import type { ToolApprovalStatus } from 'ai';
import { decideAction } from './actions/decide.ts';
import { actionSpecFor } from './actions/registry.ts';
import type { RunContext } from './context.ts';

export function approvalPolicy(ctx: RunContext) {
  return async ({
    toolCall,
  }: {
    toolCall: { toolName: string; input: unknown };
  }): Promise<ToolApprovalStatus> => {
    const spec = actionSpecFor(toolCall.toolName);
    if (!spec) return undefined;
    let decision: Awaited<ReturnType<typeof decideAction>>;
    try {
      decision = await decideAction(spec, toolCall.input, ctx);
    } catch (error) {
      const reason = `Couldn't check it: ${error instanceof Error ? error.message : String(error)}`;
      await ctx.record({
        kind: 'policy',
        payload: { tool: toolCall.toolName, outcome: 'blocked', text: reason },
      });
      return { type: 'denied', reason };
    }
    const text =
      decision.outcome === 'alone'
        ? 'Allowed by your settings'
        : decision.outcome === 'ask'
          ? `Asking you first: ${decision.reason}`
          : `Blocked: ${decision.reason}`;
    await ctx.record({
      kind: 'policy',
      payload: { tool: toolCall.toolName, outcome: decision.outcome, text },
    });
    if (decision.outcome === 'alone')
      return { type: 'approved', reason: 'Allowed by your settings' };
    if (decision.outcome === 'ask') return { type: 'user-approval', reason: decision.reason };
    return { type: 'denied', reason: decision.reason };
  };
}
