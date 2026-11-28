'use client';

import { queryKeys } from '@hikiuke/api-client/keys';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, ArrowUp, CircleCheck, Paperclip } from 'lucide-react';
import Link from 'next/link';
import { type KeyboardEvent, useState } from 'react';
import { toast } from 'sonner';
import { useUser } from '@/components/shell/user-context';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useSummary } from '@/hooks/use-summary';
import { api } from '@/lib/web-api';

const EXAMPLES = [
  'Reply to Dana and move our call to Friday afternoon',
  'Find out when the Agentware submissions close and email me a one-line reminder',
  'Read my latest email from AJ and reply with a two-line summary',
  'Look up three cheaper broadband deals in my area and list them',
] as const;

const ACK_PREVIEW_CHARS = 70;

interface Acknowledged {
  runId: string;
  request: string;
}

/**
 * "Hand it over": the main job, one step from Home. After sending, it says back what it
 * understood, where the result will appear, and that it asks before anything consequential, then
 * lets you walk away or watch (AGENTS.md §3, flows.md §7). ⌘/Ctrl+Enter sends.
 */
export function Composer({ disabledReason: serverReason }: { disabledReason: string | null }) {
  const user = useUser();
  const queryClient = useQueryClient();
  const { data: summary } = useSummary();
  const [text, setText] = useState('');
  const [ack, setAck] = useState<Acknowledged | null>(null);
  const example = EXAMPLES[new Date().getMinutes() % EXAMPLES.length];

  const disabledReason = summary?.stopped
    ? 'Everything is stopped. Resume to hand over a job.'
    : serverReason;

  const handOver = useMutation({
    mutationFn: (request: string) => api.handOver(request),
    onSuccess: (result, request) => {
      setAck({ runId: result.run.id, request });
      setText('');
      void queryClient.invalidateQueries({ queryKey: queryKeys.runs(user.id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.summary(user.id) });
    },
    onError: (error) => toast.error("I couldn't take that on", { description: error.message }),
  });
  const canSend = disabledReason === null && text.trim().length >= 3 && !handOver.isPending;

  function submit() {
    if (canSend) handOver.mutate(text.trim());
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      submit();
    }
  }

  if (ack) {
    const short =
      ack.request.length > ACK_PREVIEW_CHARS
        ? `${ack.request.slice(0, ACK_PREVIEW_CHARS)}…`
        : ack.request;
    return (
      <div className="rounded-xl border border-border bg-card p-4 shadow-float" role="status">
        <div className="flex gap-3">
          <CircleCheck className="mt-0.5 size-5 shrink-0 text-done" />
          <div className="min-w-0 space-y-1">
            <p className="text-[15px] font-medium">Got it. I'm on “{short}”.</p>
            <p className="text-[13.5px] leading-6 text-muted-foreground">
              You can walk away: it'll be in Activity when it's done. Before I send or change
              anything for you, I'll ask here in Needs you.
            </p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2 pl-8">
          <Button asChild size="sm" className="rounded-full">
            <Link href={`/runs/${ack.runId}`}>
              Watch it live
              <ArrowRight data-icon="inline-end" />
            </Link>
          </Button>
          <Button variant="ghost" size="sm" className="rounded-full" onClick={() => setAck(null)}>
            Hand over something else
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form
      className="overflow-hidden rounded-xl border border-border bg-card shadow-float focus-within:border-edge-strong"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <label htmlFor="hand-over" className="sr-only">
        Hand something over to your agent
      </label>
      <textarea
        id="hand-over"
        rows={3}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        disabled={handOver.isPending}
        placeholder={`Hand it over… e.g. "${example}"`}
        className="block w-full resize-none bg-transparent px-4 pt-4 pb-2 text-[15px] leading-relaxed outline-none placeholder:text-text-4"
      />
      <div className="flex items-center justify-between gap-2 px-3 pb-3">
        <Tooltip>
          <TooltipTrigger asChild>
            <span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled
                aria-label="Attach a file"
              >
                <Paperclip />
              </Button>
            </span>
          </TooltipTrigger>
          <TooltipContent>Attaching files arrives with Drive</TooltipContent>
        </Tooltip>
        <div className="flex items-center gap-3">
          <span className="hidden text-[12px] text-text-4 sm:inline">⌘ Enter</span>
          <Tooltip>
            <TooltipTrigger asChild>
              <span>
                <Button type="submit" size="sm" className="rounded-full px-3" disabled={!canSend}>
                  {handOver.isPending ? 'Handing over…' : 'Hand it over'}
                  <ArrowUp data-icon="inline-end" />
                </Button>
              </span>
            </TooltipTrigger>
            {disabledReason && <TooltipContent>{disabledReason}</TooltipContent>}
          </Tooltip>
        </div>
      </div>
    </form>
  );
}
