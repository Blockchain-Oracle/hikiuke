import type { Metadata } from 'next';
import { LegalPage } from '@/components/page/legal-page';

export const metadata: Metadata = { title: 'Terms' };

export default function TermsPage() {
  return (
    <LegalPage title="Terms" updated="28 November 2026">
      <section>
        <h2>What Hikiuke is</h2>
        <p>
          Hikiuke is an open-source personal agent, built for the Agentware 2026 hackathon and
          released under the MIT licence. It is offered as is, without warranty.
        </p>
      </section>
      <section>
        <h2>You decide what it may do</h2>
        <ul>
          <li>
            You choose which accounts to connect and, for each routine, what your agent may do alone
            and what it must ask you first.
          </li>
          <li>Spending always needs your approval and never goes above your cap.</li>
          <li>You can stop everything at any time.</li>
        </ul>
      </section>
      <section>
        <h2>Use it fairly</h2>
        <ul>
          <li>Only message people who expect to hear from you.</li>
          <li>Don't use it on sites whose terms forbid automation.</li>
          <li>
            Don't use it to impersonate anyone. Everything it sends says it was sent by Hikiuke for
            you.
          </li>
        </ul>
      </section>
    </LegalPage>
  );
}
