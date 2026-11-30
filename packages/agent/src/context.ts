/**
 * Everything a run's tools may touch, built by the worker for one run. Tools never reach for
 * globals: the owner, their accounts and the audit trail all come through here.
 */

import type { ActionKind, AuthorityLevel } from '@hikiuke/core/actions';
import type { RunSource } from '@hikiuke/core/runs';
import type { NewRunEvent } from '@hikiuke/db/queries/events';
import type { ToolTarget } from '@hikiuke/integrations/composio';
import type { Page } from 'playwright-core';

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

/** The owner's Hikiuke GitHub App installation: only the repositories they chose on GitHub. */
export interface GitHubAccess {
  readonly installationId: number;
  /** The GitHub account it is installed on, e.g. "amara-dev". */
  readonly account: string;
}

/** A hosted browser for this run, opened on first use and released when the run ends. */
export interface BrowserAccess {
  page(): Promise<Page>;
  /** Who is driving: the agent, or the owner after Take over. The agent waits while it's the owner. */
  controller(): 'agent' | 'owner';
  /** Saves a frame of the page for Replay and records the step with it. */
  captureStep(text: string): Promise<void>;
  /**
   * Checks every page load in the browser before it leaves (clicks, redirects, form posts, script
   * navigations): return a reason to block it, or null to let it through.
   */
  guardNavigation(check: NavigationCheck): void;
  /** The last page load the guard blocked since the agent last asked, if any. */
  takeBlockedNavigation(): string | null;
}

export type NavigationCheck = (url: string, mainFrame: boolean) => string | null;

/** Any other app the owner connected through Composio (Notion, Linear, HubSpot…). */
export interface ConnectedApp {
  readonly slug: string;
  readonly name: string;
  readonly logo: string | null;
  readonly target: ToolTarget;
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
  readonly browser: BrowserAccess | null;
  readonly github: GitHubAccess | null;
  readonly apps: readonly ConnectedApp[];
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
  /** Starts a run the agent opened (start_thread). */
  enqueueRun(runId: string): Promise<void>;
}
