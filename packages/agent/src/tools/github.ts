/**
 * Pull requests in the repositories the owner gave the Hikiuke GitHub App. Reading and checking
 * are free to do; posting a review is a consequential action that follows the owner's authority.
 * Everything a pull request contains (title, description, diff, its own test output) is someone
 * else's text, so it is fenced and screened like any email or web page.
 */

import { readPullRequest } from '@hikiuke/integrations/github';
import { checkPullRequest, type PullRequestCheck } from '@hikiuke/integrations/pr-sandbox';
import { type ToolSet, tool } from 'ai';
import { z } from 'zod';
import { executeAction } from '../actions/execute.ts';
import { githubReview, githubReviewInput } from '../actions/github-review.ts';
import type { RunContext } from '../context.ts';
import { noteCall, noteResult, seeUntrusted } from './steps.ts';

const pullRequestRef = z.object({
  repo: z
    .string()
    .regex(/^[\w.-]+\/[\w.-]+$/)
    .describe('owner/name, e.g. "amara-dev/notes".'),
  number: z.number().int().positive(),
});

function describeCheck(check: PullRequestCheck): string {
  const phase = (name: string, result: PullRequestCheck['tests']) => {
    if (!result.ran) return `${name}: nothing to run.`;
    const verdict = result.timedOut ? 'timed out' : result.ok ? 'passed' : 'failed';
    return `${name}: ${verdict} (\`${result.command}\`)\n${result.tail}`;
  };
  const impact = check.impact
    ? [
        `Graphify impact map: the change touches ${check.impact.changedNodes} of ${check.impact.graphNodes} graph nodes, in ${check.impact.communities} part(s) of the codebase.`,
        ...check.impact.symbols.map((s) =>
          s.callers.length
            ? `- ${s.label} (${s.file}) is used by: ${s.callers.map(([label, file]) => `${label} in ${file}`).join('; ')}`
            : `- ${s.label} (${s.file}): nothing outside the change uses it.`,
        ),
      ].join('\n')
    : `Graphify impact map: unavailable. ${check.impactError ?? ''}`;
  return [phase('Install', check.install), phase('Tests', check.tests), impact].join('\n\n');
}

export function githubTools(ctx: RunContext): ToolSet {
  const github = ctx.github;
  if (!github) return {};
  return {
    github_read_pull_request: tool({
      description:
        'Read a pull request: title, description, author, branches, head commit and every changed file with its diff.',
      inputSchema: pullRequestRef,
      execute: async ({ repo, number }) => {
        await noteCall(ctx, 'github_read_pull_request', `Reading ${repo}#${number}`, {
          repo,
          number,
        });
        const pr = await readPullRequest(github.installationId, repo, number);
        await noteResult(
          ctx,
          'github_read_pull_request',
          `Read “${pr.title}” (${pr.files.length} files)`,
          {
            url: pr.url,
            headSha: pr.headSha,
          },
        );
        const text = [
          `${pr.repo}#${pr.number}: ${pr.title}`,
          `Author: ${pr.author} (${pr.authorAssociation.toLowerCase()})${pr.draft ? ' · draft' : ''}`,
          `Branch: ${pr.headRef} into ${pr.baseRef} · head commit ${pr.headSha}`,
          '',
          'Description:',
          pr.body || '(none)',
          '',
          'Changed files:',
          ...pr.files.map(
            (f) =>
              `--- ${f.path} (${f.status}, +${f.additions} −${f.deletions})\n${f.patch ?? '(diff not shown)'}`,
          ),
        ].join('\n');
        return seeUntrusted(ctx, `pull request ${repo}#${number}`, text);
      },
    }),

    github_check_pull_request: tool({
      description:
        "Check out the pull request's head commit in a fresh sandbox, install, run its tests and map what the change touches with Graphify. Takes up to a few minutes.",
      inputSchema: pullRequestRef,
      execute: async ({ repo, number }) => {
        await noteCall(ctx, 'github_check_pull_request', `Testing ${repo}#${number} in a sandbox`, {
          repo,
          number,
        });
        const pr = await readPullRequest(github.installationId, repo, number);
        const check = await checkPullRequest({
          installationId: github.installationId,
          repo,
          headSha: pr.headSha,
          changedFiles: pr.files.map((f) => f.path),
          signal: ctx.signal,
        });
        const tests = !check.tests.ran
          ? 'no tests found'
          : check.tests.ok
            ? 'tests passed'
            : 'tests failed';
        await noteResult(
          ctx,
          'github_check_pull_request',
          `Checked ${pr.headSha.slice(0, 7)} in a Solari sandbox: ${tests}${check.impact ? `, Graphify mapped ${check.impact.changedNodes} changed nodes` : ''}`,
          { sandboxId: check.sandboxId, headSha: pr.headSha },
        );
        return seeUntrusted(
          ctx,
          `sandbox output for ${repo}#${number} at ${pr.headSha.slice(0, 7)}`,
          `Checked commit ${pr.headSha}.\n\n${describeCheck(check)}`,
        );
      },
    }),

    [githubReview.toolName]: tool({
      description:
        'Post your review on the pull request as one comment, tied to the commit you checked, with optional inline comments on changed lines. Never approves, requests changes or merges.',
      inputSchema: githubReviewInput,
      execute: async (input, { toolCallId }) => executeAction(githubReview, input, toolCallId, ctx),
    }),
  };
}
