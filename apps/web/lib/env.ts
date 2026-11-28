/**
 * Server environment, read once. Optional keys switch features on; the setup page uses
 * `missingKeys()` to tell a self-hoster exactly which key is missing and where to get it.
 */

import 'server-only';

function read(name: string): string | undefined {
  const value = process.env[name];
  return value && value.trim().length > 0 ? value : undefined;
}

export const env = {
  appUrl: read('BETTER_AUTH_URL') ?? 'http://localhost:3000',
  authSecret: read('BETTER_AUTH_SECRET'),
  google: {
    clientId: read('GOOGLE_CLIENT_ID'),
    clientSecret: read('GOOGLE_CLIENT_SECRET'),
  },
  github: {
    clientId: read('GITHUB_CLIENT_ID'),
    clientSecret: read('GITHUB_CLIENT_SECRET'),
  },
} as const;

export const hasGoogleSignIn = Boolean(env.google.clientId && env.google.clientSecret);
export const hasGitHubSignIn = Boolean(env.github.clientId && env.github.clientSecret);

export interface MissingKey {
  readonly name: string;
  readonly purpose: string;
  readonly whereToGetIt: string;
}

export function missingKeys(): MissingKey[] {
  const missing: MissingKey[] = [];
  if (!read('DATABASE_URL')) {
    missing.push({
      name: 'DATABASE_URL',
      purpose: 'Where Hikiuke keeps your runs and settings.',
      whereToGetIt: '`docker compose up -d db` starts one; README › Run it locally has the URL.',
    });
  }
  if (!env.authSecret) {
    missing.push({
      name: 'BETTER_AUTH_SECRET',
      purpose: 'Signs sign-in sessions.',
      whereToGetIt: 'Run `openssl rand -base64 32` and paste the result.',
    });
  }
  if (!hasGoogleSignIn && !hasGitHubSignIn) {
    missing.push({
      name: 'GOOGLE_CLIENT_ID / GITHUB_CLIENT_ID',
      purpose: 'At least one way to sign in.',
      whereToGetIt: 'See README › Sign-in for the two-minute steps.',
    });
  }
  return missing;
}
