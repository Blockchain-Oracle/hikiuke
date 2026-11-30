/**
 * Routines suggested from the inbox (PLAN P2, messenger.md §5): after Gmail connects, look at the
 * last 30 days' senders and subjects only (never bodies) and post what the agent could take off
 * the owner's hands, each with the evidence and a one-tap Turn on.
 */

import 'server-only';

import { insertAgentNote } from '@hikiuke/db/queries/notes';
import { getRoutineByTemplate, INBOX_TEMPLATE } from '@hikiuke/db/queries/routines';
import { sampleMail } from '@hikiuke/integrations/gmail';

const LOOK_BACK = 'newer_than:30d -in:sent -category:promotions';
const SAMPLE = 50;
/** How many people-sent emails make "look after new mail" worth suggesting. */
const PEOPLE_THRESHOLD = 3;
const GITHUB_THRESHOLD = 2;

const NO_REPLY = /(no-?reply|notifications?|mailer|news|updates?|alerts?)@/i;
const GITHUB = /@github\.com|notifications@github/i;
const MEETING = /\b(meet|meeting|call|sync|catch up|invitation|invite|reschedul)/i;

export interface Suggestion {
  routine: 'inbox' | 'digest' | 'pull-requests';
  title: string;
  evidence: string;
}

export async function suggestFromInbox(userId: string, connectedAccountId: string) {
  const mail = await sampleMail({ userId, connectedAccountId }, LOOK_BACK, SAMPLE).catch(() => []);
  if (mail.length === 0) return;
  const people = mail.filter((m) => !NO_REPLY.test(m.from) && !GITHUB.test(m.from));
  const meetings = people.filter((m) => MEETING.test(m.subject));
  const github = mail.filter((m) => GITHUB.test(m.from));
  const inbox = await getRoutineByTemplate(userId, INBOX_TEMPLATE);

  const suggestions: Suggestion[] = [];
  if (people.length >= PEOPLE_THRESHOLD && inbox?.status !== 'active') {
    suggestions.push({
      routine: 'inbox',
      title: 'Look after new mail',
      evidence: `${people.length} emails from people in the last month${meetings.length ? `, ${meetings.length} about meeting times` : ''}. I'd draft the replies and ask before sending.`,
    });
  }
  if (github.length >= GITHUB_THRESHOLD) {
    suggestions.push({
      routine: 'pull-requests',
      title: 'Review pull requests',
      evidence: `${github.length} GitHub emails in the last month. I'd run the tests in a sandbox and post one review per commit after you approve.`,
    });
  }
  suggestions.push({
    routine: 'digest',
    title: 'A morning brief',
    evidence: `${mail.length} emails in the last month. Each morning I'd tell you what needs you today and what can wait.`,
  });

  await insertAgentNote({
    userId,
    kind: 'suggestion',
    body: `I looked at the senders and subjects of your last month of mail (not what they say). Here's what I could take off your hands:`,
    data: { suggestions },
  });
}
