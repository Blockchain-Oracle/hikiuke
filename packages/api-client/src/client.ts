/**
 * The typed client every surface uses for /api/v1. On the web it sends the session cookie
 * (same origin); the phone and desktop apps pass a base URL and a bearer token.
 */

import type { Appearance } from '@hikiuke/core/appearance';
import type {
  ApprovalView,
  ConnectionView,
  Decision,
  HandOverResult,
  MessageAttachment,
  NeedsYou,
  QuestionView,
  ResumeResult,
  RunDetail,
  RunListItem,
  StopResult,
  Summary,
  ThreadDetail,
  ThreadListItem,
  ThreadMessageResult,
  TodayView,
} from './types.ts';

export interface ApiConfig {
  /** Empty string on the web (same origin). */
  baseUrl: string;
  getToken?: () => Promise<string | null>;
}

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(config: ApiConfig, path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body) headers.set('Content-Type', 'application/json');
  const token = config.getToken ? await config.getToken() : null;
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`${config.baseUrl}${path}`, {
    ...init,
    headers,
    credentials: config.getToken ? 'omit' : 'same-origin',
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const error = body?.error ?? { code: 'network', message: 'Something went wrong. Try again.' };
    throw new ApiRequestError(response.status, error.code, error.message);
  }
  return body as T;
}

export function createApi(config: ApiConfig) {
  const post = <T>(path: string, data?: unknown) =>
    request<T>(config, path, {
      method: 'POST',
      body: data === undefined ? undefined : JSON.stringify(data),
    });

  return {
    summary: () => request<Summary>(config, '/api/v1/summary'),
    stopEverything: () => post<StopResult>('/api/v1/controls/stop'),
    resumeEverything: () => post<ResumeResult>('/api/v1/controls/resume'),
    setTimezone: (timezone: string) =>
      post<{ timezone: string }>('/api/v1/me/timezone', { timezone }),

    today: () => request<TodayView>(config, '/api/v1/today'),
    threads: (archived = false) =>
      request<{ threads: ThreadListItem[] }>(
        config,
        `/api/v1/threads${archived ? '?archived=1' : ''}`,
      ),
    thread: (threadId: string) => request<ThreadDetail>(config, `/api/v1/threads/${threadId}`),
    sendMessage: (threadId: string, text: string, attachments: MessageAttachment[] = []) =>
      post<ThreadMessageResult>(`/api/v1/threads/${threadId}/messages`, { text, attachments }),
    updateThread: (
      threadId: string,
      change: {
        pinned?: boolean;
        muted?: boolean;
        archived?: boolean;
        read?: true;
        title?: string;
      },
    ) =>
      request<{ ok: true }>(config, `/api/v1/threads/${threadId}`, {
        method: 'PATCH',
        body: JSON.stringify(change),
      }),
    deleteThread: (threadId: string) =>
      request<{ ok: true }>(config, `/api/v1/threads/${threadId}`, { method: 'DELETE' }),
    appearance: () => request<{ appearance: Appearance }>(config, '/api/v1/settings/appearance'),
    setAppearance: (appearance: Appearance) =>
      request<{ appearance: Appearance }>(config, '/api/v1/settings/appearance', {
        method: 'PUT',
        body: JSON.stringify(appearance),
      }),

    handOver: (requestText: string) =>
      post<HandOverResult>('/api/v1/runs', { request: requestText }),
    runs: () => request<{ runs: RunListItem[] }>(config, '/api/v1/runs'),
    run: (runId: string) => request<RunDetail>(config, `/api/v1/runs/${runId}`),
    /** A run's live public replay link, if any (the URL itself is shown once, when made). */
    shareStatus: (runId: string) =>
      request<{ link: { expiresAt: string; views: number; createdAt: string } | null }>(
        config,
        `/api/v1/runs/${runId}/share`,
      ),
    shareRun: (runId: string, days: 1 | 7) =>
      post<{ url: string; expiresAt: string }>(`/api/v1/runs/${runId}/share`, { days }),
    stopSharing: (runId: string) =>
      request<{ ok: true }>(config, `/api/v1/runs/${runId}/share`, { method: 'DELETE' }),
    stopRun: (runId: string) =>
      post<{ runsStopped: number; approvalsCancelled: number }>(`/api/v1/runs/${runId}/stop`),

    needsYou: () => request<NeedsYou>(config, '/api/v1/needs-you'),
    decide: (approvalId: string, decision: Decision, actionHash: string, reason?: string) =>
      post<{ approval: ApprovalView }>(`/api/v1/approvals/${approvalId}/decide`, {
        decision,
        actionHash,
        reason,
      }),
    undoDecision: (approvalId: string) =>
      post<{ approval: ApprovalView }>(`/api/v1/approvals/${approvalId}/undo`),
    editApproval: (approvalId: string, body: string) =>
      request<{ approval: ApprovalView }>(config, `/api/v1/approvals/${approvalId}`, {
        method: 'PATCH',
        body: JSON.stringify({ body }),
      }),
    answer: (questionId: string, answer: string) =>
      post<{ question: QuestionView }>(`/api/v1/questions/${questionId}/answer`, { answer }),
    dismissNotice: (noticeId: string) => post<{ ok: true }>(`/api/v1/notices/${noticeId}/dismiss`),

    connections: () => request<{ connections: ConnectionView[] }>(config, '/api/v1/connections'),
    /** `returnTo: 'welcome'` brings the browser back into the welcome steps after consent. */
    connect: (provider: string, returnTo?: 'welcome') =>
      post<{ redirectUrl: string }>(
        `/api/v1/connections/connect/${provider}${returnTo ? `?return=${returnTo}` : ''}`,
      ),
    finishWelcome: () => post<{ ok: true }>('/api/v1/onboarding'),
    confirmGitHubInstall: (installationId: string, state: string) =>
      post<{ ok: true; account: string }>('/api/v1/connections/github/installed', {
        installationId,
        state,
      }),
    disconnect: (connectionId: string) =>
      request<{ ok: true; paused: Array<{ id: string; name: string }> }>(
        config,
        `/api/v1/connections/${connectionId}`,
        { method: 'DELETE' },
      ),
    authority: () =>
      request<{ authority: Record<string, string> }>(config, '/api/v1/settings/authority'),
    setAuthority: (kind: string, level: string) =>
      post<{ authority: Record<string, string> }>('/api/v1/settings/authority', { kind, level }),
    pushKey: () => request<{ publicKey: string }>(config, '/api/v1/push'),
    registerDevice: (
      subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
      label: string,
    ) => post<{ ok: true }>('/api/v1/devices', { ...subscription, label }),
    unregisterDevice: (endpoint: string) =>
      request<{ ok: true }>(config, '/api/v1/devices', {
        method: 'DELETE',
        body: JSON.stringify({ endpoint }),
      }),
    testAlert: () => post<{ ok: true }>('/api/v1/devices/test'),
    routines: () =>
      request<{
        routines: Array<{
          id: string;
          template: string;
          name: string;
          trigger: string;
          status: 'active' | 'paused';
          runs: number;
          lastRunAt: string | null;
          createdAt: string;
        }>;
      }>(config, '/api/v1/routines'),
    addDailyDigest: (time: string) =>
      post<{ id: string }>('/api/v1/routines', { template: 'daily_digest', time }),
    addFollowUps: (time: string) =>
      post<{ id: string }>('/api/v1/routines', { template: 'follow_ups', time }),
    addPaperWatch: (topic: string, time: string) =>
      post<{ id: string }>('/api/v1/routines', { template: 'paper_watch', topic, time }),
    setRoutineStatus: (routineId: string, status: 'active' | 'paused') =>
      post<{ status: string }>(`/api/v1/routines/${routineId}`, { status }),
    deleteRoutine: (routineId: string) =>
      request<{ ok: true }>(config, `/api/v1/routines/${routineId}`, { method: 'DELETE' }),
    runRoutineNow: (routineId: string) =>
      post<{ run: { id: string } }>(`/api/v1/routines/${routineId}/run`),
    /** GitHub routines live at /routines/pull-requests and /routines/failed-builds. */
    githubRoutine: (path: 'pull-requests' | 'failed-builds') =>
      request<{ enabled: boolean; exists: boolean }>(config, `/api/v1/routines/${path}`),
    setGitHubRoutine: (path: 'pull-requests' | 'failed-builds', enabled: boolean) =>
      post<{ enabled: boolean }>(`/api/v1/routines/${path}`, { enabled }),
    inboxRoutine: () =>
      request<{ enabled: boolean; exists: boolean }>(config, '/api/v1/routines/inbox'),
    setInboxRoutine: (enabled: boolean) =>
      post<{ enabled: boolean; delivery?: 'webhook' | 'poll'; fallbackReason?: string | null }>(
        '/api/v1/routines/inbox',
        { enabled },
      ),
    allowedRecipients: () =>
      request<{ addresses: string[] }>(config, '/api/v1/settings/recipients'),
    addAllowedRecipient: (address: string) =>
      post<{ addresses: string[] }>('/api/v1/settings/recipients', { address }),
    removeAllowedRecipient: (address: string) =>
      request<{ addresses: string[] }>(config, '/api/v1/settings/recipients', {
        method: 'DELETE',
        body: JSON.stringify({ address }),
      }),
  };
}

export type Api = ReturnType<typeof createApi>;
