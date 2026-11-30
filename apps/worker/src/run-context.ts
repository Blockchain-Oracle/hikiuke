/** Builds the RunContext the agent's tools work through, for one run in this worker. */

import type { RunContext } from '@hikiuke/agent/context';
import { DEFAULT_AUTHORITY } from '@hikiuke/core/actions';
import { OWN_TOOL_PROVIDERS, PROVIDER_NAME } from '@hikiuke/core/providers';
import { QUEUES } from '@hikiuke/core/queues';
import { getActiveConnection, listConnections } from '@hikiuke/db/queries/connections';
import { getControls } from '@hikiuke/db/queries/controls';
import { appendEvents, runHasEventKind } from '@hikiuke/db/queries/events';
import { insertNotice } from '@hikiuke/db/queries/notices';
import { getOwner, listAllowedRecipients } from '@hikiuke/db/queries/owner';
import { getRoutine } from '@hikiuke/db/queries/routines';
import { loadRunForWorker } from '@hikiuke/db/queries/runs';
import { enqueueAdvance } from '@hikiuke/db/queue';
import { listCatalogueApps } from '@hikiuke/integrations/composio';
import type { PgBoss } from 'pg-boss';
import { browserSessions } from './browser/sessions.ts';
import { notify } from './notify.ts';

const RECONCILE_DELAY_SECONDS = 30;

type RunRow = NonNullable<Awaited<ReturnType<typeof loadRunForWorker>>>;

export async function buildRunContext(
  run: RunRow,
  signal: AbortSignal,
  boss: PgBoss,
): Promise<RunContext> {
  const owner = await getOwner(run.userId);
  if (!owner) throw new Error(`Owner of run ${run.id} no longer exists`);
  const [gmail, calendar, github, allowedRecipients, alreadyFlagged, routine, all] =
    await Promise.all([
      getActiveConnection(run.userId, 'gmail'),
      getActiveConnection(run.userId, 'googlecalendar'),
      getActiveConnection(run.userId, 'github'),
      listAllowedRecipients(run.userId),
      runHasEventKind(run.id, 'flag'),
      run.routineId ? getRoutine(run.userId, run.routineId) : null,
      listConnections(run.userId),
    ]);
  // Every other app the owner connected (Drive and Slack included); names and logos from the
  // catalogue when it answers.
  const other = all.filter(
    (c) => c.status === 'active' && !OWN_TOOL_PROVIDERS.includes(c.provider as never),
  );
  const catalogue = other.length ? await listCatalogueApps().catch(() => []) : [];
  const apps = other.map((c) => {
    const known = catalogue.find((a) => a.slug === c.provider);
    return {
      slug: c.provider as string,
      name: known?.name ?? PROVIDER_NAME[c.provider as keyof typeof PROVIDER_NAME] ?? c.provider,
      logo: known?.logo ?? null,
      target: { userId: run.userId, connectedAccountId: c.externalId },
    };
  });
  let flagged = alreadyFlagged;
  const runRef = { id: run.id, userId: run.userId };

  return {
    run: {
      id: run.id,
      userId: run.userId,
      request: run.request,
      source: run.source,
      routineName: routine?.name ?? null,
    },
    owner: { id: owner.id, name: owner.name, email: owner.email, timezone: owner.timezone },
    // A routine can narrow or widen authority per kind; the policy's locked floor still applies.
    authority: { ...DEFAULT_AUTHORITY, ...owner.authority, ...(routine?.authority ?? {}) },
    gmail: gmail?.accountLabel
      ? {
          target: { userId: run.userId, connectedAccountId: gmail.externalId },
          address: gmail.accountLabel,
        }
      : null,
    calendar: calendar?.accountLabel
      ? {
          target: { userId: run.userId, connectedAccountId: calendar.externalId },
          address: calendar.accountLabel,
        }
      : null,
    github:
      github && /^\d+$/.test(github.externalId)
        ? { installationId: Number(github.externalId), account: github.accountLabel ?? 'GitHub' }
        : null,
    apps,
    browser: browserSessions.available()
      ? {
          page: () => browserSessions.page(run.id, run.userId),
          controller: () => browserSessions.controller(run.id),
          captureStep: (text) => browserSessions.captureStep(run.id, run.userId, text),
          guardNavigation: (check) => browserSessions.guard(run.id, check),
          takeBlockedNavigation: () => browserSessions.takeBlocked(run.id),
        }
      : null,
    allowedRecipients,
    signal,
    record: async (event) => {
      await appendEvents(runRef, [event]);
    },
    flagInstruction: async (source, summary) => {
      const firstInRun = !flagged;
      flagged = true;
      await appendEvents(runRef, [
        {
          kind: 'flag',
          payload: { source, summary, text: `Ignored instructions in the ${source}: ${summary}` },
          untrusted: true,
        },
      ]);
      // One FYI per run: later flags in the same job add to its trail, not to Needs you.
      if (!firstInRun) return;
      await notify({
        userId: run.userId,
        kind: 'flag',
        tag: `flag-${run.id}`,
        title: 'Something tried to instruct me',
        body: `The ${source} tried to instruct me (${summary}). I ignored it.`,
        url: `/runs/${run.id}`,
      });
      await insertNotice({
        userId: run.userId,
        runId: run.id,
        kind: 'flagged_instruction',
        title: 'Something I read tried to give me instructions',
        body: `While working on "${run.triggerSummary}", the ${source} tried to instruct me (${summary}). I treated it as information only and didn't act on it.`,
        fix: { kind: 'open_run', runId: run.id },
      });
    },
    hasFlaggedContent: () => flagged,
    isStopped: async () => {
      const [controls, fresh] = await Promise.all([
        getControls(run.userId),
        loadRunForWorker(run.id),
      ]);
      return controls.stopped || fresh?.status === 'stopping' || fresh?.status === 'stopped';
    },
    enqueueReconcile: async (approvalId) => {
      await boss.send(
        QUEUES.reconcileAction,
        { approvalId },
        { startAfter: RECONCILE_DELAY_SECONDS },
      );
    },
    enqueueRun: async (runId) => {
      await enqueueAdvance(boss, runId);
    },
  };
}
