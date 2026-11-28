/**
 * Everything a run's tools may touch, built by the worker for one run. Tools never reach for
 * globals: the owner, their accounts and the audit trail all come through here.
 */

import type { ActionKind, AuthorityLevel } from '@hikiuke/core/actions';
import type { RunSource } from '@hikiuke/core/runs';
import type { NewRunEvent } from '@hikiuke/db/queries/events';
import type { ToolTarget } from '@hikiuke/integrations/composio';

export interface RunOwner {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly timezone: string;
}

export interface GmailAccess {
  readonly target: ToolTarget;
  /** The mailbox address, e.g. "amara@gmail.com". */
  readonly address: string;
}

export interface CalendarAccess {
  readonly target: ToolTarget;
  /** The calendar owner's address, e.g. "amara@gmail.com". */
  readonly address: string;
}

export interface RunContext {
  readonly run: {
    readonly id: string;
    readonly userId: string;
    readonly request: string;
    readonly source: RunSource;
    readonly routineName: string | null;
  };
  readonly owner: RunOwner;
  readonly authority: Readonly<Record<ActionKind, AuthorityLevel>>;
  readonly gmail: GmailAccess | null;
  readonly calendar: CalendarAccess | null;
  readonly allowedRecipients: readonly string[];
  readonly signal: AbortSignal;
  /** Appends to the run's audit trail and tells every open screen. */
  record(event: NewRunEvent): Promise<void>;
  /** Content tried to instruct the agent: flag the step and tell the owner in Needs you. */
  flagInstruction(source: string, summary: string): Promise<void>;
  /** Whether anything read in this run tried to instruct the agent (sticky for the whole run). */
  hasFlaggedContent(): boolean;
  isStopped(): Promise<boolean>;
  enqueueReconcile(approvalId: string): Promise<void>;
}
