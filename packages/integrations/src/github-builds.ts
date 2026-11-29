/**
 * A failed GitHub Actions run, read the way a person debugging it would: which jobs and steps
 * failed, and the log lines around the first error, with their line numbers. Logs are the build's
 * own output (they can contain anything), so callers screen them as untrusted.
 */

import { installationOctokit } from './github.ts';

const LINES_BEFORE_ERROR = 60;
const LINES_AFTER_ERROR = 15;
const EXCERPT_MAX_CHARS = 9_000;
const TAIL_LINES_WITHOUT_ERROR = 60;
const MAX_FAILED_JOBS = 3;
/** GitHub prefixes every log line with an ISO timestamp; it only gets in the way of reading. */
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z\s?/;
const ERROR_MARKER = /##\[error\]|\bnot ok\b|\bFAIL\b|Error:|✖/;

export interface FailedJob {
  readonly name: string;
  readonly url: string;
  readonly failedSteps: readonly string[];
  /** Log lines around the first error, each prefixed with its line number in the job log. */
  readonly excerpt: string;
  readonly firstErrorLine: number | null;
}

export interface FailedRun {
  readonly repo: string;
  readonly runId: number;
  readonly workflow: string;
  readonly conclusion: string | null;
  readonly event: string;
  readonly headSha: string;
  readonly headBranch: string | null;
  readonly pullRequests: readonly number[];
  readonly url: string;
  readonly jobs: readonly FailedJob[];
}

function splitRepo(repo: string): { owner: string; repo: string } {
  const [owner = '', name = ''] = repo.split('/');
  return { owner, repo: name };
}

/** The part of a job log worth reading: around the first error, or the end if none is marked. */
function excerpt(log: string): { text: string; firstErrorLine: number | null } {
  const lines = log.split('\n').map((line) => line.replace(TIMESTAMP, ''));
  const errorIndex = lines.findIndex((line) => ERROR_MARKER.test(line));
  const start =
    errorIndex >= 0
      ? Math.max(0, errorIndex - LINES_BEFORE_ERROR)
      : Math.max(0, lines.length - TAIL_LINES_WITHOUT_ERROR);
  const end =
    errorIndex >= 0 ? Math.min(lines.length, errorIndex + LINES_AFTER_ERROR) : lines.length;
  const numbered = lines
    .slice(start, end)
    .map((line, i) => `${String(start + i + 1).padStart(5)} | ${line}`)
    .join('\n');
  return {
    text: numbered.length > EXCERPT_MAX_CHARS ? `…${numbered.slice(-EXCERPT_MAX_CHARS)}` : numbered,
    firstErrorLine: errorIndex >= 0 ? errorIndex + 1 : null,
  };
}

export async function readFailedRun(
  installationId: number,
  repo: string,
  runId: number,
): Promise<FailedRun> {
  const octokit = await installationOctokit(installationId);
  const where = splitRepo(repo);
  const { data: run } = await octokit.rest.actions.getWorkflowRun({ ...where, run_id: runId });
  const { data: jobs } = await octokit.rest.actions.listJobsForWorkflowRun({
    ...where,
    run_id: runId,
    filter: 'latest',
  });
  const failed = jobs.jobs.filter((job) => job.conclusion === 'failure').slice(0, MAX_FAILED_JOBS);
  const read = await Promise.all(
    failed.map(async (job) => {
      const response = await octokit.rest.actions
        .downloadJobLogsForWorkflowRun({ ...where, job_id: job.id })
        .catch(() => null);
      const log = typeof response?.data === 'string' ? response.data : '';
      const part = log
        ? excerpt(log)
        : { text: '(the log could not be read)', firstErrorLine: null };
      return {
        name: job.name,
        url: job.html_url ?? run.html_url,
        failedSteps: (job.steps ?? [])
          .filter((step) => step.conclusion === 'failure')
          .map((step) => step.name),
        excerpt: part.text,
        firstErrorLine: part.firstErrorLine,
      };
    }),
  );
  return {
    repo,
    runId,
    workflow: run.name ?? 'workflow',
    conclusion: run.conclusion,
    event: run.event,
    headSha: run.head_sha,
    headBranch: run.head_branch,
    pullRequests: (run.pull_requests ?? []).map((pr) => pr.number),
    url: run.html_url,
    jobs: read,
  };
}
