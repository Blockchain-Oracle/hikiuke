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
