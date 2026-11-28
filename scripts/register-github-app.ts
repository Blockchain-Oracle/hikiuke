/**
 * Registers the Hikiuke GitHub App through GitHub's manifest flow, so nobody copies keys by hand.
 *
 *   pnpm github:register https://your-hikiuke-origin
 *
 * Open the printed local link, review the app on GitHub and press Create. GitHub sends a one-time
 * code back here; this script exchanges it for the app's id, client id/secret, webhook secret and
 * private key, and writes them to .runtime/github-app.json and your .env (both gitignored).
 * One app does both jobs: "Continue with GitHub" sign-in and pull-request work in chosen repos.
 */

import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';

const LOCAL_PORT = 3272;
const LOCAL_ORIGIN = `http://127.0.0.1:${LOCAL_PORT}`;
const LOCAL_APP_ORIGIN = 'http://localhost:3270';
const ROOT = new URL('../', import.meta.url);

const publicOrigin = process.argv[2];
if (!publicOrigin?.startsWith('https://')) {
  console.error('Usage: pnpm github:register https://your-hikiuke-origin');
  process.exit(1);
}
const origin = new URL(publicOrigin).origin;
const state = randomBytes(24).toString('hex');

/** Least privilege for what Hikiuke does with repos (AGENT.md › Tools and permissions). */
const manifest = {
  name: 'Hikiuke Agent',
  url: origin,
  description:
    'Your Hikiuke agent: reviews pull requests with tests run, diagnoses failed builds and takes the first on-call pass in the repositories you choose.',
  public: true,
  hook_attributes: { url: `${origin}/api/webhooks/github`, active: true },
  redirect_url: `${LOCAL_ORIGIN}/done`,
  callback_urls: [
    `${origin}/api/auth/callback/github`,
    `${LOCAL_APP_ORIGIN}/api/auth/callback/github`,
  ],
  setup_url: `${origin}/connections`,
  setup_on_update: true,
  default_permissions: {
    metadata: 'read',
    contents: 'write',
    pull_requests: 'write',
    checks: 'write',
    issues: 'write',
    actions: 'read',
    emails: 'read',
  },
  default_events: ['pull_request', 'check_run', 'workflow_run', 'issues'],
};

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function startPage(): string {
  return `<!doctype html><meta charset="utf-8"><title>Register Hikiuke on GitHub</title>
<body style="font:15px system-ui;max-width:520px;margin:80px auto;line-height:1.5">
<h1 style="font-weight:560">Register Hikiuke on GitHub</h1>
<p>GitHub will show you the app, its permissions and its webhook before anything is created.
Press <b>Create GitHub App</b> there; you'll come back here when it's done.</p>
<form method="post" action="https://github.com/settings/apps/new?state=${state}">
<input type="hidden" name="manifest" value="${escapeHtml(JSON.stringify(manifest))}">
<button style="font:inherit;padding:10px 18px;border-radius:999px;border:0;background:#161512;color:#fff">Continue to GitHub</button>
</form></body>`;
}

interface Conversion {
  id: number;
  slug: string;
  client_id: string;
  client_secret: string;
  webhook_secret: string;
  pem: string;
  html_url: string;
}

async function convert(code: string): Promise<Conversion> {
  const response = await fetch(
    `https://api.github.com/app-manifests/${encodeURIComponent(code)}/conversions`,
    { method: 'POST', headers: { accept: 'application/vnd.github+json' } },
  );
  if (!response.ok) throw new Error(`GitHub declined the exchange (${response.status}).`);
  return (await response.json()) as Conversion;
}

function save(app: Conversion): void {
  const runtimeDir = new URL('.runtime/', ROOT);
  mkdirSync(runtimeDir, { recursive: true });
  writeFileSync(new URL('github-app.json', runtimeDir), JSON.stringify(app, null, 2), {
    mode: 0o600,
  });

  const envFile = new URL('.env', ROOT);
  const values: Record<string, string> = {
    GITHUB_APP_ID: String(app.id),
    GITHUB_APP_SLUG: app.slug,
    GITHUB_CLIENT_ID: app.client_id,
    GITHUB_CLIENT_SECRET: app.client_secret,
    GITHUB_WEBHOOK_SECRET: app.webhook_secret,
    GITHUB_APP_PRIVATE_KEY: app.pem.replaceAll('\n', '\\n'),
  };
  const kept = existsSync(envFile)
    ? readFileSync(envFile, 'utf8')
        .split('\n')
        .filter((line) => !Object.keys(values).some((key) => line.startsWith(`${key}=`)))
    : [];
  const lines = [...kept.filter(Boolean), ...Object.entries(values).map(([k, v]) => `${k}="${v}"`)];
  writeFileSync(envFile, `${lines.join('\n')}\n`, { mode: 0o600 });
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', LOCAL_ORIGIN);
  if (url.pathname === '/') {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(startPage());
    return;
  }
  const code = url.searchParams.get('code');
  if (url.pathname !== '/done' || url.searchParams.get('state') !== state || !code) {
    response.writeHead(404).end();
    return;
  }
  try {
    const app = await convert(code);
    save(app);
    response
      .writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      .end(
        `<body style="font:15px system-ui;max-width:520px;margin:80px auto"><h1 style="font-weight:560">Registered</h1><p>${escapeHtml(app.slug)} is ready. You can close this tab.</p></body>`,
      );
    console.log(
      `Registered ${app.html_url}. Credentials saved to .runtime/github-app.json and .env.`,
    );
    server.close();
  } catch (error) {
    response.writeHead(502).end('The exchange failed. Run the script again.');
    console.error(error instanceof Error ? error.message : error);
  }
});

server.listen(LOCAL_PORT, '127.0.0.1', () => {
  console.log(`Open ${LOCAL_ORIGIN}/ to register the Hikiuke GitHub App for ${origin}.`);
});
