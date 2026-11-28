'use client';

import { ArrowUp, Paperclip } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

const EXAMPLES = [
  'Reply to Dana and move our call to Friday afternoon',
  'Compare these three supplier pages and fill the cart on the cheapest',
  'Every Friday, brief me on new papers about retrieval evaluation',
  'Review the open PR on my sandbox repo and run its tests',
] as const;

/**
 * "Hand it over": the main job, one step from Home (rule 11). The agent acknowledges what it
 * understood and where the result will appear once a run exists (flows.md §7).
 */
export function Composer({ disabledReason }: { disabledReason: string | null }) {
  const [text, setText] = useState('');
  const example = EXAMPLES[new Date().getMinutes() % EXAMPLES.length];
  const canSend = disabledReason === null && text.trim().length > 0;

  return (
    <form
      className="overflow-hidden rounded-xl border border-border bg-card shadow-float focus-within:border-edge-strong"
      onSubmit={(event) => event.preventDefault()}
    >
      <label htmlFor="hand-over" className="sr-only">
        Hand something over to your agent
      </label>
      <textarea
        id="hand-over"
        rows={3}
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={`Hand it over… e.g. "${example}"`}
        className="block w-full resize-none bg-transparent px-4 pt-4 pb-2 text-[15px] leading-relaxed outline-none placeholder:text-text-4"
      />
      <div className="flex items-center justify-between gap-2 px-3 pb-3">
        <Tooltip>
          <TooltipTrigger asChild>
            <span>
              <Button type="button" variant="ghost" size="icon-sm" disabled aria-label="Attach">
                <Paperclip />
              </Button>
            </span>
          </TooltipTrigger>
          <TooltipContent>Attachments open with hand-over</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <span>
              <Button type="submit" size="sm" className="rounded-full px-3" disabled={!canSend}>
                Hand it over
                <ArrowUp data-icon="inline-end" />
              </Button>
            </span>
          </TooltipTrigger>
          {disabledReason && <TooltipContent>{disabledReason}</TooltipContent>}
        </Tooltip>
      </div>
    </form>
  );
}
