/**
 * Post one code review on a pull request: a walkthrough comment plus inline comments, tied to the
 * commit it was written for. Always a comment, never an approval or a change request, and never a
 * merge: those stay with the owner.
 */

import { postReview, readPullRequest, reviewWithMarkerExists } from '@hikiuke/integrations/github';
import { z } from 'zod';
import type { RunContext } from '../context.ts';
import { findCanaries } from '../untrusted.ts';
import type { ActionSpec } from './spec.ts';

const REVIEW_BODY_MAX_CHARS = 12_000;
const INLINE_COMMENTS_MAX = 20;

export const githubReviewInput = z.object({
  repo: z
    .string()
    .regex(/^[\w.-]+\/[\w.-]+$/)
    .describe('owner/name of the repository.'),
  number: z.number().int().positive().describe('The pull request number.'),
  commitSha: z
    .string()
    .regex(/^[0-9a-f]{40}$/)
    .describe('The head commit you reviewed (from github_read_pull_request).'),
  body: z
    .string()
    .min(1)
    .max(REVIEW_BODY_MAX_CHARS)
    .describe('The walkthrough: summary, risk, effort, impact, test result. Markdown.'),
  comments: z
    .array(
      z.object({
        path: z.string().min(1).describe('A file changed in this pull request.'),
        line: z.number().int().positive().describe('A line number in the new version of the file.'),
        body: z.string().min(1).max(2_000),
      }),
    )
    .max(INLINE_COMMENTS_MAX)
    .default([])
    .describe('Inline comments on specific changed lines.'),
});

export type GitHubReviewInput = z.infer<typeof githubReviewInput>;

function requireGitHub(ctx: RunContext) {
  if (!ctx.github) throw new Error('GitHub is not connected.');
  return ctx.github;
}

function reviewFooter(ownerName: string, ref: string): string {
  return `—\nReviewed by Hikiuke for ${ownerName}. Ref ${ref}`;
}

function fullBody(input: GitHubReviewInput, ctx: RunContext, ref: string): string {
  return `${input.body.trim()}\n\n${reviewFooter(ctx.owner.name, ref)}`;
}

export const githubReview: ActionSpec<GitHubReviewInput> = {
  toolName: 'github_post_review',
  kind: 'github_review',

  async facts(input) {
    const everything = [input.body, ...input.comments.map((c) => c.body)].join('\n');
    // A review reaches the repository's people, never new addresses: no recipient list to scope.
    return { canaries: findCanaries(everything), recipientsOutOfScope: [] };
  },

  async preview(input, ctx, ref) {
    const github = requireGitHub(ctx);
    const pr = await readPullRequest(github.installationId, input.repo, input.number);
    return {
      type: 'github_review',
      repo: input.repo,
      number: input.number,
      title: pr.title,
      commitSha: input.commitSha,
      body: input.body.trim(),
      comments: input.comments,
      footer: reviewFooter(ctx.owner.name, ref),
      prUrl: pr.url,
    };
  },

  async perform(input, ctx, ref) {
    const github = requireGitHub(ctx);
    const posted = await postReview(github.installationId, {
      repo: input.repo,
      number: input.number,
      commitSha: input.commitSha,
      body: fullBody(input, ctx, ref),
      comments: input.comments,
    });
    return {
      modelText: `Posted. The review is on ${input.repo}#${input.number} (ref ${ref}).`,
      outcome: { reviewId: posted.id, url: posted.url, ref },
      result: {
        kind: 'github_review',
        title: `Reviewed ${input.repo}#${input.number}`,
        url: posted.url,
        provider: 'github',
      },
    };
  },

  async reconcile(input, ctx, ref) {
    const github = requireGitHub(ctx);
    const landed = await reviewWithMarkerExists(
      github.installationId,
      input.repo,
      input.number,
      ref,
    );
    return landed ? 'done' : 'not_run';
  },
};
