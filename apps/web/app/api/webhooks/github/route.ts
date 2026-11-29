import { findConnectionForWebhook, setConnectionStatus } from '@hikiuke/db/queries/connections';
import { getControls } from '@hikiuke/db/queries/controls';
import { insertNotice } from '@hikiuke/db/queries/notices';
import { claimDelivery, getRoutineByTemplate } from '@hikiuke/db/queries/routines';
import { createRun } from '@hikiuke/db/queries/runs';
import { verifyWebhook } from '@hikiuke/integrations/github';
import { NextResponse } from 'next/server';
import { advance } from '@/lib/server/queue';
import { afterDisconnect } from '@/lib/server/routine-connections';

/** A review is due when a pull request is opened, reopened, gets new commits or leaves draft. */
const REVIEW_ACTIONS = new Set(['opened', 'reopened', 'synchronize', 'ready_for_review']);
const SHA_SHORT = 7;

const ok = (note: string) => NextResponse.json({ ok: true, note });

interface InstallationEvent {
  action?: string;
  installation?: { id?: number; account?: { login?: string } };
}

/**
 * The app was removed or suspended on GitHub: the connection stops, routines that need it pause,
 * and the owner is told in Needs you, so nothing quietly stops reviewing.
 */
async function handleInstallation(event: InstallationEvent) {
  if (event.action !== 'deleted' && event.action !== 'suspend') return ok('ignored');
  const installationId = event.installation?.id;
  if (!installationId) return ok('no installation');
  const connection = await findConnectionForWebhook('github', String(installationId));
  if (connection?.status !== 'active') return ok('not connected');
  await setConnectionStatus(connection.userId, connection.id, 'revoked');
  const paused = await afterDisconnect(connection.userId, connection);
  await insertNotice({
    userId: connection.userId,
    kind: 'reconnect',
    title: event.action === 'deleted' ? 'GitHub app removed' : 'GitHub app suspended',
    body: `Hikiuke can no longer see ${connection.accountLabel ?? 'your'} repositories on GitHub.${
      paused.length ? ` Paused: ${paused.map((r) => r.name).join(', ')}.` : ''
    } Connect GitHub again to pick up where I left off.`,
    fix: { kind: 'reconnect', provider: 'github' },
  });
  return ok(`marked ${event.action}`);
}

interface PullRequestEvent {
  action?: string;
  installation?: { id?: number };
  repository?: { full_name?: string };
  pull_request?: { number?: number; draft?: boolean; head?: { sha?: string } };
}

/**
 * A pull request to review. Only the repository, number and commit go into the run: the title,
 * description and code are read later as untrusted content, never placed in the instructions.
 */
async function handlePullRequest(event: PullRequestEvent) {
  if (!event.action || !REVIEW_ACTIONS.has(event.action)) return ok('ignored action');
  const pr = event.pull_request;
  const repo = event.repository?.full_name;
  const sha = pr?.head?.sha;
  if (!pr?.number || !repo || !sha || !event.installation?.id) return ok('incomplete');
  if (pr.draft) return ok('draft');

  const connection = await findConnectionForWebhook('github', String(event.installation.id));
  if (connection?.status !== 'active') return ok('not connected');
  const routine = await getRoutineByTemplate(connection.userId, 'pr_review');
  if (routine?.status !== 'active') return ok('routine off');
  if (routine.trigger.kind === 'pull_request' && routine.trigger.repos.length > 0) {
    if (!routine.trigger.repos.includes(repo)) return ok('repo not chosen');
  }
  if ((await getControls(connection.userId)).stopped) return ok('stopped');
  // One review per commit, however many events GitHub sends for it.
  if (!(await claimDelivery('github-pr', `${repo}#${pr.number}@${sha}`)))
    return ok('already queued');

  const run = await createRun({
    userId: connection.userId,
    source: 'routine',
    routineId: routine.id,
    request: `${routine.instruction}\n\nThe pull request is ${repo}#${pr.number}, head commit ${sha}.`,
    triggerSummary: `Pull request ${repo}#${pr.number} at ${sha.slice(0, SHA_SHORT)}`,
  });
  await advance(run.id);
  return ok('review started');
}

interface WorkflowRunEvent {
  action?: string;
  installation?: { id?: number };
  repository?: { full_name?: string };
  workflow_run?: {
    id?: number;
    run_attempt?: number;
    conclusion?: string | null;
    head_sha?: string;
  };
}

/**
 * A failed GitHub Actions run to diagnose. Only the repository, run id and commit go into the
 * run; the workflow's name and log are read later as untrusted content.
 */
async function handleWorkflowRun(event: WorkflowRunEvent) {
  const run = event.workflow_run;
  if (event.action !== 'completed' || run?.conclusion !== 'failure') return ok('not a failure');
  const repo = event.repository?.full_name;
  if (!run.id || !run.head_sha || !repo || !event.installation?.id) return ok('incomplete');

  const connection = await findConnectionForWebhook('github', String(event.installation.id));
  if (connection?.status !== 'active') return ok('not connected');
  const routine = await getRoutineByTemplate(connection.userId, 'build_diagnosis');
  if (routine?.status !== 'active') return ok('routine off');
  if (routine.trigger.kind === 'check_failed' && routine.trigger.repos.length > 0) {
    if (!routine.trigger.repos.includes(repo)) return ok('repo not chosen');
  }
  if ((await getControls(connection.userId)).stopped) return ok('stopped');
  // One diagnosis per run attempt, however many events GitHub sends for it.
  const attempt = run.run_attempt ?? 1;
  if (!(await claimDelivery('github-run', `${repo}/${run.id}/${attempt}`)))
    return ok('already queued');

  const job = await createRun({
    userId: connection.userId,
    source: 'routine',
    routineId: routine.id,
    request: `${routine.instruction}\n\nThe failed run is ${repo} run ${run.id}, commit ${run.head_sha}.`,
    triggerSummary: `Failed build in ${repo} at ${run.head_sha.slice(0, SHA_SHORT)}`,
  });
  await advance(job.id);
  return ok('diagnosis started');
}

/**
 * GitHub's webhook for the Hikiuke app. The signature is checked against the app's secret before
 * the body is parsed, and each delivery is handled once.
 */
export async function POST(request: Request) {
  const payload = await request.text();
  const valid = await verifyWebhook(payload, request.headers.get('x-hub-signature-256')).catch(
    () => false,
  );
  if (!valid) return NextResponse.json({ error: 'invalid signature' }, { status: 401 });
  const deliveryId = request.headers.get('x-github-delivery');
  if (!deliveryId) return ok('no delivery id');
  if (!(await claimDelivery('github', deliveryId))) return ok('duplicate');

  const name = request.headers.get('x-github-event');
  if (name === 'ping') return ok('pong');
  if (name === 'installation') return handleInstallation(JSON.parse(payload) as InstallationEvent);
  if (name === 'pull_request') return handlePullRequest(JSON.parse(payload) as PullRequestEvent);
  if (name === 'workflow_run') return handleWorkflowRun(JSON.parse(payload) as WorkflowRunEvent);
  return ok(`not handled yet: ${name}`);
}
