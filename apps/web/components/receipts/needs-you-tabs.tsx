'use client';

import { CircleCheck, History, TimerOff } from 'lucide-react';
import { EmptyState } from '@/components/page/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useNeedsYou } from '@/hooks/use-run';
import { NoticeCard } from './notice-card';
import { QuestionCard } from './question-card';
import { Receipt } from './receipt';

function Count({ n }: { n: number }) {
  return n > 0 ? (
    <span className="ml-1.5 rounded-full bg-needs-you/12 px-1.5 text-[11px] text-needs-you">
      {n}
    </span>
  ) : null;
}

/** Needs you: Waiting (decide now), Handled (what you decided and what happened), Expired. */
export function NeedsYouTabs() {
  const { data, isPending } = useNeedsYou();
  if (isPending || !data) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }
  const waitingCount = data.waiting.length + data.questions.length + data.notices.length;

  return (
    <Tabs defaultValue="waiting">
      <TabsList>
        <TabsTrigger value="waiting">
          Waiting
          <Count n={waitingCount} />
        </TabsTrigger>
        <TabsTrigger value="handled">Handled</TabsTrigger>
        <TabsTrigger value="expired">Expired</TabsTrigger>
      </TabsList>
      <TabsContent value="waiting" className="space-y-3 pt-4">
        {waitingCount === 0 ? (
          <EmptyState
            icon={CircleCheck}
            title="Nothing is waiting for you"
            body="Before I send, pay, book or push anything you haven't allowed, I'll ask here with the exact recipients, amount or change."
          />
        ) : (
          <>
            {data.waiting.map((a) => (
              <Receipt key={a.id} approval={a} showRunLink runTitle={a.run.triggerSummary} />
            ))}
            {data.questions.map((q) => (
              <QuestionCard key={q.id} question={q} runTitle={q.run.triggerSummary} />
            ))}
            {data.notices.map((n) => (
              <NoticeCard key={n.id} notice={n} />
            ))}
          </>
        )}
      </TabsContent>
      <TabsContent value="handled" className="space-y-3 pt-4">
        {data.handled.length === 0 ? (
          <EmptyState
            icon={History}
            title="No decisions yet"
            body="Everything you approve or decline stays here for a week, with what happened next."
          />
        ) : (
          data.handled.map((a) => (
            <Receipt key={a.id} approval={a} showRunLink runTitle={a.run.triggerSummary} />
          ))
        )}
      </TabsContent>
      <TabsContent value="expired" className="space-y-3 pt-4">
        {data.expired.length === 0 ? (
          <EmptyState
            icon={TimerOff}
            title="Nothing expired"
            body="If a decision runs out of time, it lands here with what didn't happen."
          />
        ) : (
          data.expired.map((a) => (
            <Receipt key={a.id} approval={a} showRunLink runTitle={a.run.triggerSummary} />
          ))
        )}
      </TabsContent>
    </Tabs>
  );
}
