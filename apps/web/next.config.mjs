import path from 'node:path';
export default {
  agentRules: false,
  serverExternalPackages: ['pg','pg-boss','better-auth','octokit'],
  turbopack: {root:path.resolve(import.meta.dirname,'../..')},
};
