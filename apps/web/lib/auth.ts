/**
 * Better Auth server instance. Google and GitHub sign-in only (no passwords). Google sign-in asks
 * for the basic profile; Gmail access is a separate, explained Composio connection.
 * `bearer()` lets the phone and desktop apps call the same JSON API with a token.
 */

import 'server-only';

import { uploadPrefix } from '@hikiuke/core/attachments';
import {
  DEFAULT_DAILY_COST_LIMIT_MICROS,
  DEFAULT_DAILY_RUN_LIMIT,
  TRIAL_DAILY_COST_LIMIT_MICROS,
  TRIAL_DAILY_RUN_LIMIT,
  TRIALS_PER_NETWORK_PER_DAY,
  USER_NAME_MAX_CHARS,
} from '@hikiuke/core/constants';
import { db } from '@hikiuke/db/client';
import { moveAccount } from '@hikiuke/db/queries/account';
import * as schema from '@hikiuke/db/schema';
import { movePrefix } from '@hikiuke/integrations/storage';
import { type BetterAuthOptions, betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import { anonymous, bearer } from 'better-auth/plugins';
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

const SECONDS_PER_DAY = 86_400;

/**
 * A new account starts safe: ask before anything consequential, modest daily limits. A trial
 * (Try it now) skips the welcome steps and gets its own smaller limits (messenger.md §8).
 */
async function createAccountDefaults(userId: string, trial: boolean): Promise<void> {
  await db
    .insert(schema.userSettings)
    .values({ userId, onboardedAt: trial ? new Date() : null })
    .onConflictDoNothing();
  await db.insert(schema.agentControls).values({ userId }).onConflictDoNothing();
  await db
    .insert(schema.budgets)
    .values({
      userId,
      dailyRunLimit: trial ? TRIAL_DAILY_RUN_LIMIT : DEFAULT_DAILY_RUN_LIMIT,
      dailyCostLimitMicros: trial ? TRIAL_DAILY_COST_LIMIT_MICROS : DEFAULT_DAILY_COST_LIMIT_MICROS,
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
          await createAccountDefaults(
            user.id,
            (user as { isAnonymous?: boolean }).isAnonymous === true,
          );
        },
      },
      // The name is said out loud on calls and used in greetings: one tidy line, never empty.
      update: {
        before: async (user) => {
          if (typeof user.name !== 'string') return;
          const name = user.name.replace(/\s+/g, ' ').trim().slice(0, USER_NAME_MAX_CHARS);
          if (!name) return false;
          return { data: { ...user, name } };
        },
      },
    },
  },
  // Try it now: a trial account with no sign-up, limited per network per day.
  rateLimit: {
    customRules: {
      '/sign-in/anonymous': { window: SECONDS_PER_DAY, max: TRIALS_PER_NETWORK_PER_DAY },
    },
  },
  plugins: [
    bearer(),
    // Keep it: signing in with Google or GitHub from a trial moves everything it made to that
    // account, then the empty trial user is deleted.
    anonymous({
      generateName: () => 'Guest',
      emailDomainName: 'trial.hikiuke.invalid',
      onLinkAccount: async ({ anonymousUser, newUser }) => {
        await moveAccount(anonymousUser.user.id, newUser.user.id);
        // The rows now name the account's own upload folder; the files follow them there.
        await movePrefix(uploadPrefix(anonymousUser.user.id), uploadPrefix(newUser.user.id)).catch(
          (error: unknown) =>
            console.warn(
              '[auth] moving trial uploads failed',
              error instanceof Error ? error.message : error,
            ),
        );
      },
    }),
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;
