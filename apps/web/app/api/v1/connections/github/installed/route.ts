import { getConnectionByExternalId, upsertConnection } from '@hikiuke/db/queries/connections';
import { userInstallations } from '@hikiuke/integrations/github';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError, readBody, withUser } from '@/lib/api';
import { ownerGitHubToken } from '@/lib/server/github-token';

const bodySchema = z.object({
  installationId: z.coerce.number().int().positive(),
  state: z.string().min(16).max(128),
});

/**
 * GitHub sends the browser back to Connections with `installation_id` and our `state`. Neither is
 * trusted alone: the state must be this owner's pending attempt, and GitHub must confirm, with the
 * owner's own sign-in token, that the installation is one they can access.
 */
export const POST = withUser(async ({ userId, request }) => {
  const body = await readBody(request, bodySchema);
  if (!body.ok) return body.response;
  const { installationId, state } = body.data;

  const attempt = await getConnectionByExternalId(userId, `install:${state}`);
  if (attempt?.provider !== 'github') {
    return apiError(400, 'unknown_attempt', "That install didn't start here, so I ignored it.");
  }
  const token = await ownerGitHubToken(request.headers);
  if (!token) {
    return apiError(
      409,
      'github_sign_in_needed',
      'Add GitHub as a sign-in method in Settings first, so I can confirm the install is yours.',
    );
  }
  const installation = (await userInstallations(token)).find((i) => i.id === installationId);
  if (!installation) {
    return apiError(403, 'not_yours', "GitHub doesn't list that install for your account.");
  }

  await upsertConnection({
    userId,
    provider: 'github',
    externalId: attempt.externalId,
    status: 'failed',
  });
  const connection = await upsertConnection({
    userId,
    provider: 'github',
    externalId: String(installation.id),
    status: 'active',
    accountLabel: installation.accountLogin,
  });
  if (!connection) {
    return apiError(409, 'taken', 'That install is already connected to another Hikiuke account.');
  }
  return NextResponse.json({ ok: true, account: installation.accountLogin });
});
