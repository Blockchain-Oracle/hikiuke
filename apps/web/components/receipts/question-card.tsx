'use client';

import { queryKeys } from '@hikiuke/api-client/keys';
import type { QuestionView } from '@hikiuke/api-client/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { MessageCircleQuestion } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { useUser } from '@/components/shell/user-context';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/web-api';

/** ask_owner: the agent needs something only you know. Answering resumes the run. */
export function QuestionCard({
  question,
  runTitle,
}: {
  question: QuestionView;
  runTitle?: string;
}) {
  const user = useUser();
  const queryClient = useQueryClient();
  const [answer, setAnswer] = useState('');
  const open = question.status === 'open';

  const send = useMutation({
    mutationFn: () => api.answer(question.id, answer.trim()),
    onSuccess: () => toast('Answer sent', { description: 'The job picks up from here.' }),
    onError: (error) => toast.error("Couldn't send your answer", { description: error.message }),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.run(user.id, question.runId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.needsYou(user.id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.summary(user.id) });
    },
  });

  return (
    <div
      id={`question-${question.id}`}
      className={`scroll-mt-20 rounded-xl border bg-card ${open ? 'border-needs-you/45 shadow-float' : 'border-border'}`}
    >
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <span className="flex min-w-0 items-center gap-2 text-[14px] font-medium">
          <MessageCircleQuestion className="size-4 shrink-0 text-needs-you" />
          <span className="truncate">
            A question for you
            {runTitle ? (
              <span className="font-normal text-muted-foreground"> · {runTitle}</span>
            ) : null}
          </span>
        </span>
        {runTitle && (
          <Link
            href={`/runs/${question.runId}`}
            className="shrink-0 text-[13px] text-muted-foreground hover:text-foreground"
          >
            Open run
          </Link>
        )}
      </div>
      <p className="px-4 pt-3 text-[14px] leading-6">{question.prompt}</p>
      {open ? (
        <form
          className="flex flex-col gap-2 p-3 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            if (answer.trim()) send.mutate();
          }}
        >
          <input
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            placeholder="Your answer"
            aria-label="Your answer"
            className="h-9 flex-1 rounded-md border border-border bg-background px-3 text-[14px] outline-none focus:border-edge-strong"
          />
          <Button
            type="submit"
            size="sm"
            className="h-9"
            disabled={send.isPending || !answer.trim()}
          >
            {send.isPending ? 'Sending…' : 'Answer'}
          </Button>
        </form>
      ) : (
        <p className="px-4 pt-2 pb-3 text-[13px] text-muted-foreground">
          {question.status === 'answered'
            ? `You answered: ${question.answer}`
            : 'Closed without an answer.'}
        </p>
      )}
    </div>
  );
}
