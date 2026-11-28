/**
 * The availability graph's conditions (01-product.md § Availability conditions, rule 2).
 * Every "can't" anywhere in the product is one of these: one line of copy and the exact fix.
 * Surfaces render from here so the words agree on web, phone, desktop and in notifications.
 */

import { type AccountProvider, PROVIDER_NAME } from './providers.ts';

export type FixTarget =
  | { kind: 'connect'; provider: AccountProvider }
  | { kind: 'reconnect'; provider: AccountProvider }
  | { kind: 'resume_everything' }
  | { kind: 'resume_routine'; routineId: string }
  | { kind: 'open_run'; runId: string }
  | { kind: 'settings'; section: 'money' | 'recipients' | 'alerts' | 'authority' }
  | { kind: 'hand_back'; runId: string }
  | { kind: 'enable_alerts' }
  | { kind: 'none' };

export interface Unavailable {
  readonly id: string;
  readonly copy: string;
  readonly fixLabel: string | null;
  readonly fix: FixTarget;
}

export const conditions = {
  notConnected: (provider: AccountProvider): Unavailable => ({
    id: `not_connected:${provider}`,
    copy: `Connect ${PROVIDER_NAME[provider]} so I can work with it.`,
    fixLabel: `Connect ${PROVIDER_NAME[provider]}`,
    fix: { kind: 'connect', provider },
  }),
  connectionExpired: (provider: AccountProvider): Unavailable => ({
    id: `connection_expired:${provider}`,
    copy: `${PROVIDER_NAME[provider]} access expired.`,
    fixLabel: 'Reconnect',
    fix: { kind: 'reconnect', provider },
  }),
  scopeMissing: (provider: AccountProvider, what: string): Unavailable => ({
    id: `scope_missing:${provider}`,
    copy: `I can't ${what} with the access ${PROVIDER_NAME[provider]} gave me.`,
    fixLabel: 'Reconnect with more access',
    fix: { kind: 'reconnect', provider },
  }),
  stoppedEverything: (): Unavailable => ({
    id: 'stopped_everything',
    copy: 'Everything is stopped.',
    fixLabel: 'Resume',
    fix: { kind: 'resume_everything' },
  }),
  routinePaused: (routineId: string): Unavailable => ({
    id: 'routine_paused',
    copy: 'This routine is paused.',
    fixLabel: 'Resume routine',
    fix: { kind: 'resume_routine', routineId },
  }),
  runNotActive: (runId: string): Unavailable => ({
    id: 'run_not_active',
    copy: 'This run already finished.',
    fixLabel: 'Open result',
    fix: { kind: 'open_run', runId },
  }),
  userInControl: (runId: string): Unavailable => ({
    id: 'session_user_in_control',
    copy: 'You have control. Hand back when you are done.',
    fixLabel: 'Hand back',
    fix: { kind: 'hand_back', runId },
  }),
  overCap: (amount: string, cap: string): Unavailable => ({
    id: 'over_cap',
    copy: `${amount} is over your ${cap} per-payment cap.`,
    fixLabel: 'Raise cap',
    fix: { kind: 'settings', section: 'money' },
  }),
  recipientNotAllowed: (address: string): Unavailable => ({
    id: 'recipient_not_allowed',
    copy: `${address} isn't on your allowed list.`,
    fixLabel: 'Review allowed recipients',
    fix: { kind: 'settings', section: 'recipients' },
  }),
  pushNotEnabled: (): Unavailable => ({
    id: 'push_not_enabled',
    copy: 'Turn on alerts so I can reach you when I need a decision.',
    fixLabel: 'Turn on alerts',
    fix: { kind: 'enable_alerts' },
  }),
} as const;
