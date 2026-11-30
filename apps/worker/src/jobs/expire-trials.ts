/**
 * Try it now workspaces end after a day unless kept (messenger.md §8): this deletes each one with
 * everything it made, after revoking what it connected at the provider.
 */

import { deleteAccountEverywhere } from '@hikiuke/agent/account';
import { TRIAL_LIFETIME_MS } from '@hikiuke/core/constants';
import { listExpiredTrials } from '@hikiuke/db/queries/account';

export async function expireTrials() {
  const expired = await listExpiredTrials(new Date(Date.now() - TRIAL_LIFETIME_MS));
  for (const trial of expired) {
    try {
      const receipt = await deleteAccountEverywhere(trial.id);
      console.info('[trials] ended', trial.id, receipt);
    } catch (error) {
      console.error('[trials] could not end', trial.id, error);
    }
  }
}
