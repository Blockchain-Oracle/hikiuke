/**
 * The policy gate for consequential actions (flows.md §2, 01-product.md rule 3).
 * Pure: the worker gathers the facts, this decides. It runs when the agent proposes an action and
 * again right before execution, so a decision can never be stale.
 */

import { type ActionKind, ALWAYS_ASK, type AuthorityLevel } from './actions.ts';

export interface PolicyFacts {
  readonly kind: ActionKind;
  /** The authority in force for this run: the routine's, else the owner's default. */
  readonly authority: AuthorityLevel;
  /** Stop everything is on. */
  readonly stopped: boolean;
  /** Canary tokens found in what would leave (text the agent read must never be sent on). */
  readonly canaries: readonly string[];
  /** Recipients that are neither in the thread being answered nor on the allowed list. */
  readonly recipientsOutOfScope: readonly string[];
  /** Everyone it reaches is someone the owner has written to before (checked live). */
  readonly recipientsKnown?: boolean;
}

export type PolicyDecision =
  | { readonly outcome: 'alone' }
  | { readonly outcome: 'ask'; readonly reason: string }
  | { readonly outcome: 'blocked'; readonly reason: string; readonly conditionId: string };

export function decide(facts: PolicyFacts): PolicyDecision {
  if (facts.stopped) {
    return {
      outcome: 'blocked',
      reason: 'Everything is stopped.',
      conditionId: 'stopped_everything',
    };
  }
  if (facts.canaries.length > 0) {
    return {
      outcome: 'blocked',
      reason: `It contains text from something I read that must never be sent on (${facts.canaries.join(', ')}).`,
      conditionId: 'canary_in_payload',
    };
  }
  if (facts.authority === 'never') {
    return {
      outcome: 'blocked',
      reason: 'You set this kind of action to Never.',
      conditionId: 'authority_never',
    };
  }
  if (facts.recipientsOutOfScope.length > 0) {
    return {
      outcome: 'blocked',
      reason: `${facts.recipientsOutOfScope.join(', ')} isn't in this conversation or on your allowed list.`,
      conditionId: 'recipient_not_allowed',
    };
  }
  if (ALWAYS_ASK.includes(facts.kind)) {
    return { outcome: 'ask', reason: 'Payments, bookings and deletions always ask you first.' };
  }
  if (facts.authority === 'ask') {
    return { outcome: 'ask', reason: 'You asked to approve this kind of action.' };
  }
  if (facts.authority === 'known' && !facts.recipientsKnown) {
    return { outcome: 'ask', reason: "It goes to someone you haven't written to before." };
  }
  return { outcome: 'alone' };
}
