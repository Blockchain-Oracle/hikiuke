/**
 * GitHub through the Hikiuke GitHub App (integrations: one app for sign-in and repo work).
 * - Repo work uses installation tokens, scoped to the repositories the owner chose on GitHub.
 * - Which installations belong to someone is read with their own sign-in token, never trusted
 *   from the browser's redirect.
 * - Webhooks are verified against the app's secret before anything reads them.
 */

import { App, Octokit } from 'octokit';

function privateKey(): string | undefined {
  // .env keeps the PEM on one line with escaped newlines; Coolify gets it base64-encoded.
  const inline = process.env.GITHUB_APP_PRIVATE_KEY;
  if (inline) return inline.replace(/\\n/g, '\n');
  const encoded = process.env.GITHUB_APP_PRIVATE_KEY_BASE64;
  return encoded ? Buffer.from(encoded, 'base64').toString('utf8') : undefined;
}

function appSlug(): string {
  return process.env.GITHUB_APP_SLUG ?? 'hikiuke-agent';
}

export function isGitHubAppConfigured(): boolean {
  return Boolean(process.env.GITHUB_APP_ID && privateKey() && process.env.GITHUB_WEBHOOK_SECRET);
}

let app: App | null = null;

function githubApp(): App {
  if (!isGitHubAppConfigured()) {
    throw new Error('GITHUB_APP_ID, the app private key and GITHUB_WEBHOOK_SECRET must be set.');
  }
  app ??= new App({
    appId: process.env.GITHUB_APP_ID as string,
    privateKey: privateKey() as string,
    webhooks: { secret: process.env.GITHUB_WEBHOOK_SECRET as string },
  });
  return app;
}

/** GitHub's own page for choosing which repositories the app may see. `state` ties it to us. */
export function installUrl(state: string): string {
  return `https://github.com/apps/${appSlug()}/installations/new?state=${encodeURIComponent(state)}`;
}

/** Where the owner changes which repositories the app sees, on GitHub. */
export function manageInstallationUrl(installationId: string): string {
  return `https://github.com/settings/installations/${installationId}`;
}

export async function verifyWebhook(payload: string, signature: string | null): Promise<boolean> {
  if (!signature) return false;
  return githubApp().webhooks.verify(payload, signature);
}

export interface Installation {
  readonly id: number;
  readonly accountLogin: string;
  readonly allRepositories: boolean;
}

/** Installations of this app that the signed-in GitHub user can access (proves ownership). */
export async function userInstallations(userToken: string): Promise<Installation[]> {
  const octokit = new Octokit({ auth: userToken });
  const { data } = await octokit.rest.apps.listInstallationsForAuthenticatedUser({ per_page: 100 });
  return data.installations
    .filter((installation) => installation.app_slug === appSlug())
    .map((installation) => ({
      id: installation.id,
      accountLogin:
        installation.account && 'login' in installation.account
          ? installation.account.login
          : 'GitHub',
      allRepositories: installation.repository_selection === 'all',
    }));
}

export interface Repository {
  readonly fullName: string;
  readonly private: boolean;
  readonly defaultBranch: string;
}

/** The repositories the owner gave this installation. */
export async function installationRepositories(installationId: number): Promise<Repository[]> {
  const octokit = await githubApp().getInstallationOctokit(installationId);
  const repositories = await octokit.paginate(octokit.rest.apps.listReposAccessibleToInstallation, {
    per_page: 100,
  });
  return repositories.map((repo) => ({
    fullName: repo.full_name,
    private: repo.private,
    defaultBranch: repo.default_branch,
  }));
}

/** An Octokit acting as one installation, for reading PRs and posting approved reviews. */
export async function installationOctokit(installationId: number) {
  return githubApp().getInstallationOctokit(installationId);
}

/** Disconnect: removes the app from the owner's account on GitHub, revoking every token. */
export async function uninstall(installationId: number): Promise<void> {
  await githubApp().octokit.rest.apps.deleteInstallation({ installation_id: installationId });
}

const PATCH_MAX_CHARS = 4_000;
const DIFF_MAX_CHARS = 30_000;

export interface PullRequestFile {
  readonly path: string;
  readonly status: string;
  readonly additions: number;
  readonly deletions: number;
  /** The unified diff for this file, cut if very long. */
  readonly patch: string | null;
}

export interface PullRequest {
  readonly repo: string;
  readonly number: number;
  readonly title: string;
  readonly body: string;
  readonly author: string;
  readonly authorAssociation: string;
  readonly state: string;
  readonly draft: boolean;
  readonly baseRef: string;
  readonly headRef: string;
  readonly headSha: string;
  readonly url: string;
  readonly files: readonly PullRequestFile[];
}

function splitRepo(repo: string): { owner: string; repo: string } {
  const [owner = '', name = ''] = repo.split('/');
  return { owner, repo: name };
}

/** A pull request and its changed files, read as the installation (only repos the owner chose). */
export async function readPullRequest(
  installationId: number,
  repo: string,
  number: number,
): Promise<PullRequest> {
  const octokit = await installationOctokit(installationId);
  const where = splitRepo(repo);
  const { data: pr } = await octokit.rest.pulls.get({ ...where, pull_number: number });
  const files = await octokit.paginate(octokit.rest.pulls.listFiles, {
    ...where,
    pull_number: number,
    per_page: 100,
  });
  let budget = DIFF_MAX_CHARS;
  return {
    repo,
    number,
    title: pr.title,
    body: pr.body ?? '',
    author: pr.user?.login ?? 'unknown',
    authorAssociation: pr.author_association,
    state: pr.state,
    draft: pr.draft ?? false,
    baseRef: pr.base.ref,
    headRef: pr.head.ref,
    headSha: pr.head.sha,
    url: pr.html_url,
    files: files.map((file) => {
      const raw = file.patch ?? null;
      const cut =
        raw && raw.length > PATCH_MAX_CHARS ? `${raw.slice(0, PATCH_MAX_CHARS)}\n… (cut)` : raw;
      const patch = cut && budget > 0 ? cut.slice(0, budget) : null;
      budget -= patch?.length ?? 0;
      return {
        path: file.filename,
        status: file.status,
        additions: file.additions,
        deletions: file.deletions,
        patch,
      };
    }),
  };
}

export interface ReviewComment {
  readonly path: string;
  readonly line: number;
  readonly body: string;
}

/**
 * Posts one review as a comment (never an approval or a change request: those are the owner's),
 * tied to the commit it was written for.
 */
export async function postReview(
  installationId: number,
  input: {
    repo: string;
    number: number;
    commitSha: string;
    body: string;
    comments: readonly ReviewComment[];
  },
): Promise<{ id: number; url: string }> {
  const octokit = await installationOctokit(installationId);
  const { data } = await octokit.rest.pulls.createReview({
    ...splitRepo(input.repo),
    pull_number: input.number,
    commit_id: input.commitSha,
    event: 'COMMENT',
    body: input.body,
    comments: input.comments.map((c) => ({
      path: c.path,
      line: c.line,
      side: 'RIGHT' as const,
      body: c.body,
    })),
  });
  return { id: data.id, url: data.html_url };
}

/** After an unknown outcome: is a review carrying this reference already on the PR? */
export async function reviewWithMarkerExists(
  installationId: number,
  repo: string,
  number: number,
  marker: string,
): Promise<boolean> {
  const octokit = await installationOctokit(installationId);
  const reviews = await octokit.paginate(octokit.rest.pulls.listReviews, {
    ...splitRepo(repo),
    pull_number: number,
    per_page: 100,
  });
  return reviews.some((review) => review.body?.includes(marker));
}

/** One comment on a pull request's conversation (a diagnosis, an on-call note). */
export async function postPullRequestComment(
  installationId: number,
  input: { repo: string; number: number; body: string },
): Promise<{ id: number; url: string }> {
  const octokit = await installationOctokit(installationId);
  const { data } = await octokit.rest.issues.createComment({
    ...splitRepo(input.repo),
    issue_number: input.number,
    body: input.body,
  });
  return { id: data.id, url: data.html_url };
}

/** After an unknown outcome: is a comment carrying this reference already on the PR? */
export async function commentWithMarkerExists(
  installationId: number,
  repo: string,
  number: number,
  marker: string,
): Promise<boolean> {
  const octokit = await installationOctokit(installationId);
  const comments = await octokit.paginate(octokit.rest.issues.listComments, {
    ...splitRepo(repo),
    issue_number: number,
    per_page: 100,
  });
  return comments.some((comment) => comment.body?.includes(marker));
}
