'use client';

import { queryKeys } from '@hikiuke/api-client/keys';
import type { NoticeView } from '@hikiuke/api-client/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CircleAlert, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useUser } from '@/components/shell/user-context';
import { Button } from '@/components/ui/button';
import { timeAgo } from '@/lib/format';
import { api } from '@/lib/web-api';

/** FYI items: nothing to decide, but you should know (a flagged instruction, a failure). */
export function NoticeCard({ notice }: { notice: NoticeView }) {
  const user = useUser();
  const queryClient = useQueryClient();
  const dismiss = useMutation({
    mutationFn: () => api.dismissNotice(notice.id),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.needsYou(user.id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.summary(user.id) });
    },
  });
  const Icon = notice.kind === 'flagged_instruction' ? ShieldAlert : CircleAlert;

  return (
    <div className="flex gap-3 rounded-xl border border-border bg-card px-4 py-3">
      <Icon
        className={`mt-0.5 size-4 shrink-0 ${notice.kind === 'failure' ? 'text-failed' : 'text-needs-you'}`}
      />
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-medium">{notice.title}</p>
        <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">{notice.body}</p>
        <p className="mt-1.5 flex items-center gap-3 text-[12px] text-text-3">
          {timeAgo(notice.createdAt)}
          {notice.runId && (
            <Link
              href={`/runs/${notice.runId}`}
              className="text-muted-foreground hover:text-foreground"
            >
              Open run
            </Link>
          )}
        </p>
      </div>
      <Button
        variant="ghost"
        size="sm"
        disabled={dismiss.isPending}
        onClick={() => dismiss.mutate()}
      >
        Got it
      </Button>
    </div>
  );
}
