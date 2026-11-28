import type { Metadata } from 'next';
import { PageBody, PageHeader } from '@/components/page/page-header';
import { RoutinesView } from '@/components/routines/routines-view';

export const metadata: Metadata = { title: 'Routines' };

export default function RoutinesPage() {
  return (
    <PageBody>
      <PageHeader
        title="Routines"
        description="Jobs that run by themselves while you're away: when new mail arrives, or at a time you choose."
      />
      <RoutinesView />
    </PageBody>
  );
}
