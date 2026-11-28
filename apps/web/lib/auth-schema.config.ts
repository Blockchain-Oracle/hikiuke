/**
 * Only for `pnpm auth:generate`: the Better Auth CLI reads this to write the auth tables into
 * packages/db/src/schema/auth.ts. It mirrors the parts of lib/auth.ts that shape the schema
 * (adapter and plugins) without importing the schema it generates.
 */

import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { bearer } from 'better-auth/plugins';

export const auth = betterAuth({
  database: drizzleAdapter({} as never, { provider: 'pg' }),
  socialProviders: {
    google: { clientId: 'schema-only', clientSecret: 'schema-only' },
    github: { clientId: 'schema-only', clientSecret: 'schema-only' },
  },
  plugins: [bearer()],
});
