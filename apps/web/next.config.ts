import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

const workspaceRoot = fileURLToPath(new URL('../../', import.meta.url));

// One .env at the repo root serves every app in local development. Containers get real env vars
// and never ship a .env file.
const rootEnvFile = `${workspaceRoot}.env`;
if (existsSync(rootEnvFile)) process.loadEnvFile(rootEnvFile);

const nextConfig: NextConfig = {
  // Our root AGENTS.md already points agents at the bundled Next docs.
  agentRules: false,
  output: 'standalone',
  outputFileTracingRoot: workspaceRoot,
  turbopack: { root: workspaceRoot },
  transpilePackages: [
    '@hikiuke/agent',
    '@hikiuke/api-client',
    '@hikiuke/core',
    '@hikiuke/db',
    '@hikiuke/integrations',
    '@hikiuke/tokens',
  ],
  // Node-only libraries the server loads at runtime rather than bundling.
  serverExternalPackages: ['pg-boss', '@composio/core'],
  typedRoutes: true,
  devIndicators: false,
  // Logos of connected apps come from Composio's logo service.
  images: { remotePatterns: [{ protocol: 'https', hostname: 'logos.composio.dev' }] },
};

export default nextConfig;
