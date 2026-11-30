/**
 * Mail triage end to end (messenger.md §9): code rules, then the classifier, then one decision.
 * Needs you → a job thread; worth telling → a line in the agent thread; everything else is filed
 * quietly with its reason. The owner never hears about codes, their own sign-ins or bulk mail.
 */

import { classifyMail, type MailKind } from './classify.ts';
import { applyRules, type FiledCategory, type MailFacts } from './rules.ts';

/** Confidence at or above which a yes counts. */
const YES = 0.7;
/** A person asking, a meeting or a money problem needs less certainty to reach the owner. */
const LEANING_YES = 0.4;
const TELL_THRESHOLD = 0.6;

export interface TriageDecision {
  readonly bucket: 'needs_you' | 'worth_telling' | 'filed';
  readonly category: string;
  readonly reason: string;
  readonly decidedBy: string;
  /** The classifier's one line, when it ran. */
  readonly headline: string | null;
  readonly costMicros: number;
}

const FILED_KIND: Partial<Record<MailKind, FiledCategory>> = {
  newsletter: 'newsletters',
  marketing: 'promotions',
  cold_pitch: 'cold_pitches',
  receipt: 'receipts',
  service_update: 'service_notices',
};

const FILED_REASON: Record<FiledCategory, string> = {
  codes_and_sign_ins: 'A code, or a notice about your own sign-in or sign-up.',
  newsletters: 'A newsletter.',
  promotions: 'A promotion.',
  receipts: 'A receipt with nothing to do.',
  service_notices: 'A service notice with nothing to do.',
  cold_pitches: 'A sales pitch you did not ask for.',
};

const URGENT_KINDS: readonly MailKind[] = ['person_asks', 'meeting', 'money_problem'];

export async function triageMail(
  m: MailFacts,
  signals: { ownerWroteBefore: boolean },
  abortSignal?: AbortSignal,
): Promise<TriageDecision> {
  const ruled = applyRules(m);
  if (ruled) {
    return {
      bucket: ruled.bucket,
      category: ruled.category,
      reason: ruled.reason,
      decidedBy: `rule:${ruled.rule}`,
      headline: null,
      costMicros: 0,
    };
  }

  const c = await classifyMail(m, signals, abortSignal);
  const base = { decidedBy: 'classifier', headline: c.headline, costMicros: c.costMicros };

  if (c.kind === 'account_notice') {
    return c.someoneElse >= 0.5
      ? {
          ...base,
          bucket: 'needs_you',
          category: c.kind,
          reason: 'An account change you may not have made.',
        }
      : {
          ...base,
          bucket: 'filed',
          category: 'codes_and_sign_ins',
          reason: FILED_REASON.codes_and_sign_ins,
        };
  }
  // Something of theirs is broken: never filed silently, at least a heads-up.
  if (c.kind === 'problem_alert') {
    return {
      ...base,
      bucket: c.needsOwner >= YES ? 'needs_you' : 'worth_telling',
      category: c.kind,
      reason: c.headline,
    };
  }
  const filedAs = FILED_KIND[c.kind];
  if (filedAs && c.needsOwner < YES) {
    return { ...base, bucket: 'filed', category: filedAs, reason: FILED_REASON[filedAs] };
  }
  if (
    c.needsOwner >= YES ||
    (URGENT_KINDS.includes(c.kind) && c.needsOwner >= LEANING_YES) ||
    (signals.ownerWroteBefore && c.kind === 'person_asks')
  ) {
    return { ...base, bucket: 'needs_you', category: c.kind, reason: c.headline };
  }
  if (c.worthTelling >= TELL_THRESHOLD) {
    return { ...base, bucket: 'worth_telling', category: c.kind, reason: c.headline };
  }
  return {
    ...base,
    bucket: 'filed',
    category: 'service_notices',
    reason: FILED_REASON.service_notices,
  };
}
