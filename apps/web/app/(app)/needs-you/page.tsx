import { CircleCheck, History, TimerOff } from 'lucide-react';
import type { Metadata } from 'next';
import { EmptyState } from '@/components/page/empty-state';
import { PageBody, PageHeader } from '@/components/page/page-header';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export const metadata: Metadata = { title: 'Needs you' };

export default function NeedsYouPage() {
  return (
    <PageBody>
      <PageHeader
        title="Needs you"
        description="Decisions, sign-ins and questions your agent is waiting on, with the exact details."
      />
      <Tabs defaultValue="waiting">
        <TabsList>
          <TabsTrigger value="waiting">Waiting</TabsTrigger>
          <TabsTrigger value="handled">Handled</TabsTrigger>
          <TabsTrigger value="expired">Expired</TabsTrigger>
        </TabsList>
        <TabsContent value="waiting" className="pt-4">
          <EmptyState
            icon={CircleCheck}
            title="Nothing is waiting for you"
            body="Before I send, pay, book or push anything you haven't allowed, I'll ask here with the exact recipients, amount or change."
          />
        </TabsContent>
        <TabsContent value="handled" className="pt-4">
          <EmptyState
            icon={History}
            title="No decisions yet"
            body="Everything you approve or decline stays here, with what happened next."
          />
        </TabsContent>
        <TabsContent value="expired" className="pt-4">
          <EmptyState
            icon={TimerOff}
            title="Nothing expired"
            body="If a decision runs out of time, it lands here with what didn't happen, so you can ask again."
          />
        </TabsContent>
      </Tabs>
    </PageBody>
  );
}
