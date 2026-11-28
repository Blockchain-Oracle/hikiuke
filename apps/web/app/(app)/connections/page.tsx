import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ConnectionsView } from '@/components/connections/connections-view';
import { PageBody, PageHeader } from '@/components/page/page-header';

export const metadata: Metadata = { title: 'Connections' };

export default function ConnectionsPage() {
  return (
    <PageBody>
      <PageHeader
        title="Connections"
        description="The accounts your agent works with. You connect them once on the provider's own screen, and can disconnect any time."
      />
      <Suspense>
        <ConnectionsView />
      </Suspense>
    </PageBody>
  );
}
