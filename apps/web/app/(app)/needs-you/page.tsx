import type { Metadata } from 'next';
import { PageBody, PageHeader } from '@/components/page/page-header';
import { NeedsYouTabs } from '@/components/receipts/needs-you-tabs';

export const metadata: Metadata = { title: 'Needs you' };

export default function NeedsYouPage() {
  return (
    <PageBody>
      <PageHeader
        title="Needs you"
        description="Decisions, questions and warnings your agent is waiting on, with the exact details."
      />
      <NeedsYouTabs />
    </PageBody>
  );
}
