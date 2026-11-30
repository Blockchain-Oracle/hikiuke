/**
 * Routine templates: standing jobs a person switches on (flows.md §5). Each says what wakes it,
 * what it does, and what it needs connected. The instruction is the owner's standing request.
 */

import type { AccountProvider } from './providers.ts';

export const ROUTINE_TEMPLATES = [
  'inbox_assistant',
  'daily_digest',
  'pr_review',
  'build_diagnosis',
  'paper_watch',
  'daily_job',
  'follow_ups',
] as const;
export type RoutineTemplate = (typeof ROUTINE_TEMPLATES)[number];

export interface RoutineTemplateInfo {
  readonly name: string;
  readonly description: string;
  readonly instruction: string;
  readonly needs: readonly AccountProvider[];
}

export const ROUTINE_TEMPLATE_INFO: Record<RoutineTemplate, RoutineTemplateInfo> = {
  inbox_assistant: {
    name: 'Look after new mail',
    description: 'Each new email starts a job: reply when it needs one, leave the rest alone.',
    instruction:
      'A new email arrived. Triage it and handle it the way I would: reply if it needs a reply, and tell me what you did. Leave newsletters, receipts and notifications alone.',
    needs: ['gmail'],
  },
  daily_digest: {
    name: 'Daily digest',
    description: 'Each morning: what came in, what needs you today, and what is on your calendar.',
    instruction:
      "It's my morning digest. Look at what arrived in my inbox in the last 24 hours and at today's calendar. Write a short brief: what needs me today, what can wait, and what I can ignore. Do not send or change anything.",
    needs: ['gmail'],
  },
  pr_review: {
    name: 'Review pull requests',
    description:
      'Each new or updated pull request in the repositories you chose: tests run in a sandbox, the impact mapped, one review posted.',
    instruction:
      'A pull request opened or changed. Review it the way a careful senior engineer would: read it, check its head commit (install, tests and the Graphify impact map), then post one review tied to that commit: what it changes, the risk, the effort to review, what else it touches and the test result, with inline comments on specific lines where they help. Never approve, request changes or merge.',
    needs: ['github'],
  },
  build_diagnosis: {
    name: 'Diagnose failed builds',
    description:
      'Each failed GitHub Actions run in the repositories you chose: the real cause, the log line it comes from, and the smallest fix.',
    instruction:
      'A build failed. Read the failed run, find the real cause and the log line it comes from, and say what the smallest fix is. If the run belongs to a pull request, post the diagnosis there as one comment. Never delete tests, push, or repeat anything secret that appears in the log.',
    needs: ['github'],
  },
  paper_watch: {
    name: 'Watch new papers',
    description:
      'Every day: new papers on a topic from arXiv and OpenAlex, each with why it matters and a link. Quiet when there is nothing new.',
    instruction: 'Check for new papers on the topic below.',
    needs: [],
  },
  follow_ups: {
    name: 'Chase replies',
    description:
      'Each morning: emails you sent that got no reply in a few days. It drafts a short follow-up for the ones worth chasing, and asks before sending.',
    instruction: `It's my daily follow-up check. Search my sent mail with gmail_search for "in:sent older_than:3d newer_than:14d". Open the threads with gmail_read_thread and keep only those where my message is still the last one, it went to a real person (not a no-reply address, a company's automated mail, a newsletter or a receipt), and it asked them a question or asked them to do something. For at most three of those, the most important first, propose a follow-up as a reply in that thread with send_email_reply: one or two friendly sentences in my voice that remind them of what I asked, with no apology and no pressure. Then say which threads you nudged and which you left alone and why. If nothing needs chasing, say so in one line. Never chase the same thread twice in a row of days unless they replied in between.`,
    needs: ['gmail'],
  },
  daily_job: {
    name: 'Every day',
    description: 'A job you handed over that runs again every day at the time you chose.',
    instruction: 'Run the job below.',
    needs: [],
  },
};

/** A job handed over as "every day" (by voice or in a chat): the owner's words, run daily. */
export function dailyJobInstruction(request: string): string {
  return `${request}\n\nThis runs every day. Lead with what is new or changed today; if nothing is, say so in one line. Do not send, buy or change anything without asking me.`;
}

/** A paper watch's standing request, for one topic (PLAN S05). */
export function paperWatchInstruction(topic: string): string {
  return `Check for new papers on "${topic}". Call papers_search with that topic and since set to yesterday's date in my time zone. If there are new papers, list each with one line on why it matters to this topic and its link, newest first. If there are none, say so in one line. If a source couldn't be checked, say which. Do not send or change anything.`;
}

/** "07:30" -> the cron line pg-boss runs in the owner's time zone. */
export function dailyCron(time: string): string {
  const [hour, minute] = time.split(':').map(Number);
  return `${minute ?? 0} ${hour ?? 0} * * *`;
}

/** The trigger in plain words, the same on every surface. */
export function describeTrigger(trigger: {
  kind: string;
  time?: string;
  timezone?: string;
}): string {
  if (trigger.kind === 'email') return 'When a new email arrives in Gmail';
  if (trigger.kind === 'pull_request') return 'When a pull request opens or changes on GitHub';
  if (trigger.kind === 'check_failed') return 'When a GitHub Actions run fails';
  if (trigger.kind === 'schedule')
    return `Every day at ${trigger.time ?? '08:00'} (${trigger.timezone ?? 'UTC'})`;
  return 'When its trigger fires';
}
