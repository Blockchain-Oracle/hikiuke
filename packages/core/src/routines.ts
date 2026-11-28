/**
 * Routine templates: standing jobs a person switches on (flows.md §5). Each says what wakes it,
 * what it does, and what it needs connected. The instruction is the owner's standing request.
 */

import type { AccountProvider } from './providers.ts';

export const ROUTINE_TEMPLATES = ['inbox_assistant', 'daily_digest'] as const;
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
};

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
  if (trigger.kind === 'schedule')
    return `Every day at ${trigger.time ?? '08:00'} (${trigger.timezone ?? 'UTC'})`;
  return 'When its trigger fires';
}
