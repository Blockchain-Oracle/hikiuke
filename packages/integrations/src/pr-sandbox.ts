/**
 * Checks a pull request the way a careful reviewer would, in a fresh Solari sandbox (a microVM of
 * its own): clone exactly the PR's commit, install, run the tests, and map what the change touches
 * with Graphify. The repository token is read-only, for that one repository, and is revoked and
 * removed from the clone before any of the PR's code runs, so an install script finds nothing.
 * Everything that comes back is the PR's own output: callers screen it as untrusted.
 */

import { SandboxClient } from '@solarisdk/sandbox';
import { App, Octokit } from 'octokit';

const SANDBOX_IDLE_MS = 20 * 60_000;
const SANDBOX_CPU = 2;
const SANDBOX_MEMORY_MB = 4096;
const CLONE_TIMEOUT_MS = 120_000;
const INSTALL_TIMEOUT_MS = 300_000;
const TEST_TIMEOUT_MS = 300_000;
const GRAPHIFY_TIMEOUT_MS = 300_000;
const OUTPUT_TAIL_CHARS = 3_500;
/** Graphify needs Python 3.11.5+; the sandbox image has 3.11.2, so uv brings its own. */
const GRAPHIFY_PYTHON = '3.12';
const GRAPHIFY_PACKAGE = 'graphifyy';
const REPO_DIR = '/root/repo';

export interface PhaseResult {
  readonly ran: boolean;
  readonly ok: boolean;
  readonly command: string;
  /** The end of the output, where failures usually are. */
  readonly tail: string;
  readonly timedOut: boolean;
}

export interface ImpactSymbol {
  readonly label: string;
  readonly file: string;
  /** Code elsewhere that uses it: label, file and relation. */
  readonly callers: ReadonlyArray<readonly [string, string, string]>;
}

export interface ImpactMap {
  readonly graphNodes: number;
  readonly graphEdges: number;
  readonly changedNodes: number;
  readonly communities: number;
  readonly symbols: readonly ImpactSymbol[];
}

export interface PullRequestCheck {
  readonly sandboxId: string;
  readonly install: PhaseResult;
  readonly tests: PhaseResult;
  readonly impact: ImpactMap | null;
  readonly impactError: string | null;
}

function tail(text: string): string {
  return text.length > OUTPUT_TAIL_CHARS ? `…${text.slice(-OUTPUT_TAIL_CHARS)}` : text;
}

function appClient(): App {
  const key = process.env.GITHUB_APP_PRIVATE_KEY
    ? process.env.GITHUB_APP_PRIVATE_KEY.replace(/\\n/g, '\n')
    : Buffer.from(process.env.GITHUB_APP_PRIVATE_KEY_BASE64 ?? '', 'base64').toString('utf8');
  return new App({ appId: process.env.GITHUB_APP_ID as string, privateKey: key });
}

/** A token that can only read this one repository, for the clone. */
async function readOnlyToken(installationId: number, repo: string): Promise<string> {
  const name = repo.split('/')[1] ?? repo;
  const { data } = await appClient().octokit.rest.apps.createInstallationAccessToken({
    installation_id: installationId,
    repositories: [name],
    permissions: { contents: 'read' },
  });
  return data.token;
}

async function revoke(token: string): Promise<void> {
  await new Octokit({ auth: token }).rest.apps.revokeInstallationAccessToken().catch(() => {});
}

/** How to install and test, from what the repository contains. */
const DETECT_AND_RUN = (phase: 'install' | 'test') => `
cd ${REPO_DIR}
has() { [ -f "$1" ]; }
if has package.json; then
  if has pnpm-lock.yaml; then PM="corepack pnpm"; INSTALL="corepack pnpm install --frozen-lockfile";
  elif has yarn.lock; then PM="corepack yarn"; INSTALL="corepack yarn install --immutable";
  elif has package-lock.json; then PM="npm"; INSTALL="npm ci";
  else PM="npm"; INSTALL="npm install"; fi
  if grep -q '"test"' package.json; then TEST="$PM test"; else TEST="node --test"; fi
elif has pyproject.toml || has requirements.txt; then
  INSTALL="python3 -m pip install -q -r requirements.txt 2>/dev/null || python3 -m pip install -q -e ."
  TEST="python3 -m pytest -q"
elif find . -name '*.test.*' -not -path '*/node_modules/*' | grep -q .; then
  INSTALL=""; TEST="node --test"
else
  INSTALL=""; TEST=""
fi
${phase === 'install' ? 'echo "$ $INSTALL"; [ -z "$INSTALL" ] && exit 0; sh -c "$INSTALL"' : 'echo "$ $TEST"; [ -z "$TEST" ] && echo "No tests found." && exit 0; sh -c "$TEST"'}
`;

/** Reads Graphify's graph and lists what the changed files define and who uses it elsewhere. */
const IMPACT_SCRIPT = String.raw`
import json, sys, collections
changed = [p.strip('./') for p in sys.argv[1:]]
g = json.load(open('graphify-out/graph.json'))
nodes = g.get('nodes', [])
edges = g.get('links') or g.get('edges') or []
def src(n): return str(n.get('source_file') or n.get('file') or '').lstrip('./')
def match(f, c): return bool(f) and (f == c or f.endswith('/' + c) or c.endswith('/' + f))
by_id = {n.get('id'): n for n in nodes}
changed_nodes = [n for n in nodes if any(match(src(n), c) for c in changed)]
ids = {n.get('id') for n in changed_nodes}
callers = collections.defaultdict(set)
for e in edges:
    s, t = e.get('source'), e.get('target')
    s = s.get('id') if isinstance(s, dict) else s
    t = t.get('id') if isinstance(t, dict) else t
    if t in ids and s not in ids:
        c = by_id.get(s, {})
        callers[t].add((str(c.get('label') or s), src(c), str(e.get('relation') or e.get('type') or 'uses')))
out = {
  'graphNodes': len(nodes), 'graphEdges': len(edges), 'changedNodes': len(changed_nodes),
  'communities': len({n.get('community') for n in changed_nodes if n.get('community') is not None}),
  'symbols': [{'label': str(n.get('label') or n.get('id')), 'file': src(n),
               'callers': sorted(callers.get(n.get('id'), set()))[:8]} for n in changed_nodes][:25],
}
print(json.dumps(out))
`;

function shell(script: string) {
  return { args: ['-lc', script] };
}

/**
 * Runs the whole check and always kills the sandbox. `changedFiles` comes from GitHub's API, not
 * from the PR's own code, so the impact map is about the real change.
 */
export async function checkPullRequest(input: {
  installationId: number;
  repo: string;
  headSha: string;
  changedFiles: readonly string[];
  signal?: AbortSignal;
}): Promise<PullRequestCheck> {
  const client = new SandboxClient({ apiKey: process.env.SOLARI_API_KEY as string });
  const sandbox = await client.create({
    cpu: SANDBOX_CPU,
    memMb: SANDBOX_MEMORY_MB,
    idleTimeoutMs: SANDBOX_IDLE_MS,
  } as Parameters<SandboxClient['create']>[0]);
  try {
    const token = await readOnlyToken(input.installationId, input.repo);
    const remote = `https://x-access-token:${token}@github.com/${input.repo}.git`;
    const cloned = await sandbox.commands.run('sh', {
      ...shell(
        `git init -q ${REPO_DIR} && cd ${REPO_DIR} && git fetch -q --depth 1 "${remote}" ${input.headSha} && git checkout -q FETCH_HEAD && rm -f .git/FETCH_HEAD`,
      ),
      timeoutMs: CLONE_TIMEOUT_MS,
    });
    // Gone before any of the PR's code runs.
    await revoke(token);
    if (cloned.exitCode !== 0) {
      throw new Error(`Couldn't fetch commit ${input.headSha.slice(0, 7)}: ${tail(cloned.stderr)}`);
    }

    const install = await sandbox.commands.run('sh', {
      ...shell(DETECT_AND_RUN('install')),
      timeoutMs: INSTALL_TIMEOUT_MS,
    });
    const installRan = !install.stdout.startsWith('$ \n') && install.stdout.trim() !== '$';
    const tests = await sandbox.commands.run('sh', {
      ...shell(DETECT_AND_RUN('test')),
      timeoutMs: TEST_TIMEOUT_MS,
    });

    let impact: ImpactMap | null = null;
    let impactError: string | null = null;
    const files = input.changedFiles.map((f) => `'${f.replace(/'/g, '')}'`).join(' ');
    const graph = await sandbox.commands.run('sh', {
      ...shell(
        [
          'curl -LsSf https://astral.sh/uv/install.sh | sh >/dev/null 2>&1',
          'export PATH="$HOME/.local/bin:$PATH"',
          `uv tool install -q --python ${GRAPHIFY_PYTHON} ${GRAPHIFY_PACKAGE} >/dev/null 2>&1`,
          `cd ${REPO_DIR}`,
          'graphify extract . --code-only >/dev/null 2>&1',
          `printf '%s' '${Buffer.from(IMPACT_SCRIPT).toString('base64')}' | base64 -d > /tmp/impact.py`,
          `python3 /tmp/impact.py ${files}`,
        ].join(' && '),
      ),
      timeoutMs: GRAPHIFY_TIMEOUT_MS,
    });
    if (graph.exitCode === 0) {
      try {
        impact = JSON.parse(graph.stdout.trim().split('\n').pop() ?? '') as ImpactMap;
      } catch {
        impactError = 'Graphify ran but its graph could not be read.';
      }
    } else {
      impactError = graph.timedOut
        ? 'Graphify took too long on this repository.'
        : `Graphify could not map this repository: ${tail(graph.stderr || graph.stdout)}`;
    }

    return {
      sandboxId: (sandbox as unknown as { id: string }).id,
      install: {
        ran: installRan,
        ok: install.exitCode === 0,
        command: install.stdout.split('\n')[0]?.replace(/^\$ /, '') ?? '',
        tail: tail(`${install.stdout}\n${install.stderr}`.trim()),
        timedOut: install.timedOut,
      },
      tests: {
        ran: !tests.stdout.includes('No tests found.'),
        ok: tests.exitCode === 0,
        command: tests.stdout.split('\n')[0]?.replace(/^\$ /, '') ?? '',
        tail: tail(`${tests.stdout}\n${tests.stderr}`.trim()),
        timedOut: tests.timedOut,
      },
      impact,
      impactError,
    };
  } finally {
    await sandbox.kill().catch(() => {});
  }
}
