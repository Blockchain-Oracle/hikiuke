/**
 * A consequential action: something that affects other people or the outside world (flows.md §2).
 * Each one says how to gather live facts for the policy, what its Receipt shows, how to perform it
 * once, and how to check the destination when the outcome is unknown.
 */

import type { ActionKind } from '@hikiuke/core/actions';
import type { PolicyFacts } from '@hikiuke/core/policy';
import type { ReceiptPreview } from '@hikiuke/core/receipts';
import type { RunContext } from '../context.ts';

export type LiveFacts = Pick<PolicyFacts, 'canaries' | 'recipientsOutOfScope' | 'recipientsKnown'>;

export interface PerformResult {
  /** What the model is told. */
  readonly modelText: string;
  /** Stored on the approval as its outcome. */
  readonly outcome: Record<string, unknown>;
  /** A result card for the run page, if the action produced something to open. */
  readonly result?: { kind: string; title: string; url: string | null; provider: string };
}

export interface ActionSpec<Input> {
  readonly toolName: string;
  readonly kind: ActionKind;
  facts(input: Input, ctx: RunContext): Promise<LiveFacts>;
  preview(input: Input, ctx: RunContext, ref: string): Promise<ReceiptPreview>;
  /** `approved` is the Receipt the owner saw, for actions that recheck the live page against it. */
  perform(
    input: Input,
    ctx: RunContext,
    ref: string,
    approved: ReceiptPreview,
  ): Promise<PerformResult>;
  /** After an unknown outcome: did it land? */
  reconcile(input: Input, ctx: RunContext, ref: string): Promise<'done' | 'not_run'>;
}
