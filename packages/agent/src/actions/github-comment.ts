/**
 * Post one comment on a pull request's conversation: a failed-build diagnosis, for example. It
 * follows the same authority as reviews (Settings › Posting on GitHub) and carries Hikiuke's
 * reference, which also proves whether it was posted.
 */

import {
  commentWithMarkerExists,
  postPullRequestComment,
  readPullRequest,
} from '@hikiuke/integrations/github';
import { z } from 'zod';
import type { RunContext } from '../context.ts';
import { findCanaries } from '../untrusted.ts';
import type { ActionSpec } from './spec.ts';

const COMMENT_MAX_CHARS = 12_000;

export const githubCommentInput = z.object({
  repo: z
    .string()
    .regex(/^[\w.-]+\/[\w.-]+$/)
    .describe('owner/name of the repository.'),
  number: z.number().int().positive().describe('The pull request number.'),
  body: z.string().min(1).max(COMMENT_MAX_CHARS).describe('The comment, in Markdown.'),
});

export type GitHubCommentInput = z.infer<typeof githubCommentInput>;

function requireGitHub(ctx: RunContext) {
  if (!ctx.github) throw new Error('GitHub is not connected.');
  return ctx.github;
}

function commentFooter(ownerName: string, ref: string): string {
  return `—\nPosted by Hikiuke for ${ownerName}. Ref ${ref}`;
}

export const githubComment: ActionSpec<GitHubCommentInput> = {
  toolName: 'github_post_comment',
  kind: 'github_review',

  async facts(input) {
    return { canaries: findCanaries(input.body), recipientsOutOfScope: [] };
  },

  async preview(input, ctx, ref) {
    const github = requireGitHub(ctx);
    const pr = await readPullRequest(github.installationId, input.repo, input.number);
    return {
      type: 'github_comment',
      repo: input.repo,
      number: input.number,
      title: pr.title,
      body: input.body.trim(),
      footer: commentFooter(ctx.owner.name, ref),
      prUrl: pr.url,
    };
  },

  async perform(input, ctx, ref) {
    const github = requireGitHub(ctx);
    const posted = await postPullRequestComment(github.installationId, {
      repo: input.repo,
      number: input.number,
      body: `${input.body.trim()}\n\n${commentFooter(ctx.owner.name, ref)}`,
    });
    return {
      modelText: `Posted. The comment is on ${input.repo}#${input.number} (ref ${ref}).`,
      outcome: { commentId: posted.id, url: posted.url, ref },
      result: {
        kind: 'github_comment',
        title: `Commented on ${input.repo}#${input.number}`,
        url: posted.url,
        provider: 'github',
      },
    };
  },

  async reconcile(input, ctx, ref) {
    const github = requireGitHub(ctx);
    const landed = await commentWithMarkerExists(
      github.installationId,
      input.repo,
      input.number,
      ref,
    );
    return landed ? 'done' : 'not_run';
  },
};
