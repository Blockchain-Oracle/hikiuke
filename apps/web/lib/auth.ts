/**
 * Better Auth server instance. Google and GitHub sign-in only (no passwords). Google sign-in asks
 * for the basic profile; Gmail access is a separate, explained Composio connection.
 * `bearer()` lets the phone and desktop apps call the same JSON API with a token.
 */

import 'server-only';

import { DEFAULT_DAILY_COST_LIMIT_MICROS, DEFAULT_DAILY_RUN_LIMIT } from '@hikiuke/core/constants';
import { db } from '@hikiuke/db/client';
import * as schema from '@hikiuke/db/schema';
import { type BetterAuthOptions, betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import { bearer } from 'better-auth/plugins';
import { env } from './env.ts';

type SocialProviders = NonNullable<BetterAuthOptions['socialProviders']>;

function socialProviders(): SocialProviders {
  const providers: SocialProviders = {};
  if (env.google.clientId && env.google.clientSecret) {
    providers.google = { clientId: env.google.clientId, clientSecret: env.google.clientSecret };
  }
  if (env.github.clientId && env.github.clientSecret) {
    providers.github = { clientId: env.github.clientId, clientSecret: env.github.clientSecret };
  }
  return providers;
}

/** A new account starts safe: ask before anything consequential, modest daily limits. */
async function createAccountDefaults(userId: string): Promise<void> {
  await db.insert(schema.userSettings).values({ userId }).onConflictDoNothing();
  await db.insert(schema.agentControls).values({ userId }).onConflictDoNothing();
  await db
    .insert(schema.budgets)
    .values({
      userId,
      dailyRunLimit: DEFAULT_DAILY_RUN_LIMIT,
      dailyCostLimitMicros: DEFAULT_DAILY_COST_LIMIT_MICROS,
    })
    .onConflictDoNothing();
}

export const auth = betterAuth({
  baseURL: env.appUrl,
  secret: env.authSecret,
  database: drizzleAdapter(db, { provider: 'pg', schema }),
  socialProviders: socialProviders(),
  trustedOrigins: [env.appUrl, 'hikiuke://'],
  // Failed sign-ins and failed "add a sign-in method" land on a page that explains them.
  onAPIError: { errorURL: `${env.appUrl}/auth-error` },
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          await createAccountDefaults(user.id);
        },
      },
    },
  },
  plugins: [bearer(), nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
