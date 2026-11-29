import 'server-only';

import { getActiveConnection } from '@hikiuke/db/queries/connections';
import { listWebPushDevices } from '@hikiuke/db/queries/devices';
import { listRoutines, routineRunStats } from '@hikiuke/db/queries/routines';
import { hasHandedOver } from '@hikiuke/db/queries/setup';

export type GuideIcon = 'mail' | 'routine' | 'pick' | 'bell' | 'send';

export interface GuideCard {
  readonly key: string;
  readonly icon: GuideIcon;
  readonly href: string;
  readonly title: string;
  readonly body: string;
  readonly logos: readonly string[];
  /** Set up and waiting for its first result: shown as a status, not a to-do. */
  readonly waiting: boolean;
}

function firstResultLine(trigger: { kind: string; time?: string }): string {
  if (trigger.kind === 'schedule') {
    return `Your first one arrives at ${trigger.time ?? '08:00'}, your time. It lands in Activity.`;
  }
  return 'Waiting for your next email. What I do shows up in Activity, and anything that needs you comes to Needs you.';
}

/**
 * Home's first-run guide (flows.md §11), built from what is actually set up. Each card disappears
 * once it's done; a routine keeps a card until its first result lands. Nothing left, no section.
 */
export async function guideCards(userId: string): Promise<GuideCard[]> {
  const [gmail, routines, stats, devices, handedOver] = await Promise.all([
    getActiveConnection(userId, 'gmail'),
    listRoutines(userId),
    routineRunStats(userId),
    listWebPushDevices(userId),
    hasHandedOver(userId),
  ]);
  const runsByRoutine = new Map(stats.map((s) => [s.routineId, s.runs]));
  const cards: GuideCard[] = [];

  if (!gmail) {
    cards.push({
      key: 'connect',
      icon: 'mail',
      href: '/connections',
      title: 'Connect your inbox',
      body: 'So I can answer meeting requests, look after new mail and write your morning brief.',
      logos: ['gmail', 'googlecalendar'],
      waiting: false,
    });
  }

  for (const routine of routines) {
    if (routine.status !== 'active' || (runsByRoutine.get(routine.id) ?? 0) > 0) continue;
    cards.push({
      key: `routine-${routine.id}`,
      icon: 'routine',
      href: '/routines',
      title: `${routine.name} is on`,
      body: firstResultLine(routine.trigger),
      logos: [],
      waiting: true,
    });
  }

  if (gmail && routines.length === 0) {
    cards.push({
      key: 'pick',
      icon: 'pick',
      href: '/welcome',
      title: 'Choose what I look after',
      body: 'New email, a morning brief, errands on the web. Pick any; each one runs while you are away.',
      logos: [],
      waiting: false,
    });
  }

  if (devices.length === 0) {
    cards.push({
      key: 'alerts',
      icon: 'bell',
      href: '/settings#alerts',
      title: 'Turn on alerts',
      body: "So I can reach you when I need a decision, even when you're not here.",
      logos: [],
      waiting: false,
    });
  }

  if (!handedOver) {
    cards.push({
      key: 'hand-over',
      icon: 'send',
      href: '/home#hand-over',
      title: 'Hand over your first job',
      body: 'Anything from "compare these suppliers" to "summarise this thread". I say where the result will be.',
      logos: [],
      waiting: false,
    });
  }

  return cards;
}
