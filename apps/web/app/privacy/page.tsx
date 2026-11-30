import type { Metadata } from 'next';
import { LegalPage } from '@/components/page/legal-page';

export const metadata: Metadata = { title: 'Privacy' };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy" updated="28 November 2026">
      <section>
        <h2>What Hikiuke keeps</h2>
        <ul>
          <li>Your name, email address and picture from the account you sign in with.</li>
          <li>
            The routines you set up, the jobs you hand over, and a record of every step your agent
            takes for you: what it read, decided, called and got back. You can download or delete
            it.
          </li>
          <li>
            Your timezone, your limits (spending caps, allowed recipients) and your devices for
            alerts.
          </li>
        </ul>
      </section>
      <section>
        <h2>Who else sees what</h2>
        <ul>
          <li>
            Composio holds the access to the accounts you connect (Gmail, Calendar, Drive, Slack).
            Hikiuke never sees your passwords.
          </li>
          <li>
            Anthropic's Claude (through OpenRouter) reads the content a job needs in order to do it.
          </li>
          <li>Solari runs the browsers and code sandboxes your agent works in.</li>
          <li>Keenable runs web searches. We send it topics, never the text of your emails.</li>
          <li>
            ElevenLabs carries voice calls: it hears you and speaks the answers. A call's recording
            and transcript are kept with your account, and deleted with it.
          </li>
          <li>arXiv and OpenAlex answer paper searches. We send them the topic only.</li>
        </ul>
      </section>
      <section>
        <h2>What Hikiuke never does</h2>
        <ul>
          <li>Sell or share your data for advertising.</li>
          <li>
            Send, pay, book or post without your permission, unless you allowed that kind of action
            for that routine.
          </li>
          <li>
            Type your passwords. When a site needs you to sign in, it hands the browser to you.
          </li>
        </ul>
      </section>
      <section>
        <h2>Leaving</h2>
        <p>
          Disconnecting an account stops access from that moment. Deleting your Hikiuke account
          removes your connections, routines, runs and records, and signs you out everywhere.
        </p>
      </section>
    </LegalPage>
  );
}
