/**
 * Code rules for incoming mail (messenger.md §9), run before any model call: free, instant and
 * certain. They file what the owner never needs to hear about (one-time codes, their own sign-ins,
 * notices about apps they connected, bulk mail) and always surface account danger.
 */

export type FiledCategory =
  | 'codes_and_sign_ins'
  | 'newsletters'
  | 'promotions'
  | 'receipts'
  | 'service_notices'
  | 'cold_pitches';

export interface MailFacts {
  readonly from: string;
  readonly fromAddress: string;
  readonly subject: string;
  /** Plain text (or the preview) of the message. */
  readonly text: string;
  /** Gmail labels on the message (CATEGORY_PROMOTIONS, IMPORTANT…). */
  readonly labels: readonly string[];
  /** True when the message carries a List-Unsubscribe header. */
  readonly bulk: boolean;
}

export interface RuleVerdict {
  readonly bucket: 'needs_you' | 'filed';
  readonly category: FiledCategory | 'account_danger';
  readonly reason: string;
  readonly rule: string;
}

const CODE_WORDS =
  /\b(verification|registration|sign[- ]?in|log[- ]?in|one[- ]time|security|confirmation|authentication|access|login)\s+code\b|\byour code is\b|\bOTP\b|\bpasscode\b|\b2fa code\b/i;
const CODE_DIGITS = /\b\d{4,8}\b/;
const CODE_FIRST = /^\s*\d{4,8}\s+is\s+your\b/i;

/** The owner's own sign-ins and sign-ups: they started it, so there is nothing to tell them. */
const OWN_SIGN_IN =
  /\bnew (sign[- ]?in|login|log-in|device)\b|\bsigned in (to|on|from)\b|\bsuccessful(ly)? (sign[- ]?in|login)\b|\bwelcome back\b|\byou('ve| have) (just )?(signed|logged) in\b|\bverify (your|this) (email|sign[- ]?in|account)\b|\bemail verification\b|\bconfirm your (email|account|sign[- ]?up|registration)\b|\bactivate your account\b|\bcomplete your (sign[- ]?up|registration)\b|\bmagic link\b|\bsign[- ]?in link\b/i;
const APP_ACCESS =
  /\b(was|were|has been) (granted|given) access\b|\bshared some google account data\b|\bconnected (an )?app\b|\bauthori[sz]ed (an )?(app|application)\b|\bthird[- ]party (app|access)\b|\binstalled (a |the )?github app\b|\bnew oauth\b|\baccess to your (google|github) account\b/i;

/** Account danger always reaches the owner, whatever else the mail looks like. */
const ACCOUNT_DANGER =
  /\b(password (was |has been )?(changed|reset))\b|\b2-?step verification (was |has been )?(turned off|disabled)\b|\btwo[- ]factor (authentication )?(was |has been )?(turned off|disabled)\b|\bnew forwarding (address|rule)\b|\brecovery (email|phone) (was |has been )?changed\b|\bsuspicious (sign[- ]?in|activity|login)\b|\baccount (has been |was )?(locked|suspended|compromised)\b|\bunusual (sign[- ]?in|activity)\b|\bsomeone (has |just )?(used|tried)\b/i;

const NO_REPLY =
  /^(no-?reply|do-?not-?reply|noreply|notifications?|alerts?|security|accounts?|mailer-daemon|info|news|hello|team|verify|verification|confirm(ations?)?|auth|login|signin|system|automated)@/i;
/** Mail that says outright a machine sent it. */
const AUTOMATED_TEXT =
  /\bthis is an automated (e-?mail|message|notification)\b|\b(automated|automatic) (e-?mail )?verification\b|\bplease do not reply to this (e-?mail|message)\b/i;

/** Apps the owner connects through Hikiuke; notices about them are the owner's own doing. */
const OWN_CONNECTION_APPS = /\b(composio|hikiuke|solari|keenable)\b/i;

export function oneTimeCode(m: MailFacts): boolean {
  const hay = `${m.subject}\n${m.text.slice(0, 1200)}`;
  if (CODE_FIRST.test(m.subject)) return true;
  return CODE_WORDS.test(hay) && CODE_DIGITS.test(hay);
}

/** Runs the rules in order. Returns null when the model should decide. */
export function applyRules(m: MailFacts): RuleVerdict | null {
  const hay = `${m.subject}\n${m.text.slice(0, 2000)}`;
  if (ACCOUNT_DANGER.test(hay)) {
    return {
      bucket: 'needs_you',
      category: 'account_danger',
      reason: 'It says something changed on one of your accounts. Check it was you.',
      rule: 'account-danger',
    };
  }
  if (oneTimeCode(m)) {
    return {
      bucket: 'filed',
      category: 'codes_and_sign_ins',
      reason: 'A one-time code. You asked for it, so there was nothing to tell you.',
      rule: 'one-time-code',
    };
  }
  if (
    OWN_SIGN_IN.test(hay) &&
    (NO_REPLY.test(m.fromAddress) || m.bulk || AUTOMATED_TEXT.test(hay))
  ) {
    return {
      bucket: 'filed',
      category: 'codes_and_sign_ins',
      reason: 'A notice about your own sign-in or sign-up.',
      rule: 'own-sign-in',
    };
  }
  if (APP_ACCESS.test(hay) && (NO_REPLY.test(m.fromAddress) || OWN_CONNECTION_APPS.test(hay))) {
    return {
      bucket: 'filed',
      category: 'codes_and_sign_ins',
      reason: 'A notice about an app you connected yourself.',
      rule: 'own-app-access',
    };
  }
  if (m.labels.includes('CATEGORY_PROMOTIONS')) {
    return {
      bucket: 'filed',
      category: 'promotions',
      reason: 'Gmail put it in Promotions.',
      rule: 'gmail-promotions',
    };
  }
  return null;
}
