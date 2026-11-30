'use client';

import { ATTACHMENTS_ONLY_TEXT, type Attachment } from '@hikiuke/core/attachments';
import { cn } from 'cn';
import { Check, CheckCheck, CircleAlert, CircleStop, RotateCcw, Zap } from 'lucide-react';
import type { ReactNode } from 'react';
import { AgentText } from '@/components/runs/agent-text';
import { useUser } from '@/components/shell/user-context';
import { clockTime, dayLabel } from '@/lib/format';
import { WorkingDots } from '../list/thread-row';
import { AttachmentTiles } from './attachment-tiles';

/** A pill floating over the wallpaper, readable on any colour. */
function FloatingChip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className="flex justify-center py-1.5">
      <span
        className={cn(
          'rounded-full bg-chip px-3 py-1 text-[13px] font-medium text-chip-foreground backdrop-blur-md',
          className,
        )}
      >
        {children}
      </span>
    </div>
  );
}

export function DayChip({ at }: { at: string }) {
  const { timeZone } = useUser();
  return <FloatingChip>{dayLabel(at, timeZone)}</FloatingChip>;
}

export function TriggerChip({ text, at }: { text: string; at: string }) {
  const { timeZone } = useUser();
  return (
    <FloatingChip className="inline-flex max-w-[90%] items-center gap-1.5">
      <Zap className="size-3.5 shrink-0" />
      <span className="truncate">{text}</span>
      <span className="opacity-70">· {clockTime(at, timeZone)}</span>
    </FloatingChip>
  );
}

function Time({
  at,
  inverted,
  children,
}: {
  at: string;
  inverted?: boolean;
  children?: ReactNode;
}) {
  const { timeZone } = useUser();
  return (
    <span
      className={cn(
        'float-right mt-1.5 ml-3 inline-flex translate-y-1 items-center gap-1 text-[11.5px] tabular-nums',
        inverted ? 'text-white/75' : 'text-muted-foreground',
      )}
    >
      {clockTime(at, timeZone)}
      {children}
    </span>
  );
}

/**
 * Your words: on the right, in your accent colour. ✓ sent, ✓✓ the agent has them. Photos and
 * files you attached sit above the words; a files-only message shows just the files.
 */
export function OwnerBubble({
  text,
  at,
  delivered,
  attachments = [],
}: {
  text: string;
  at: string;
  delivered: boolean;
  attachments?: readonly Attachment[];
}) {
  const filesOnly = attachments.length > 0 && text === ATTACHMENTS_ONLY_TEXT;
  return (
    <div className="flex justify-end pl-12">
      <div
        className={cn(
          'msg-text max-w-[min(560px,100%)] rounded-[20px] rounded-br-md bg-bubble-out px-3.5 py-2 text-bubble-out-foreground shadow-bubble',
          attachments.length > 0 && 'w-[min(340px,100%)] px-1.5 pt-1.5',
        )}
      >
        {attachments.length > 0 && <AttachmentTiles attachments={attachments} inverted />}
        <div className={cn(attachments.length > 0 && 'flow-root px-2 pt-1')}>
          {!filesOnly && <span className="whitespace-pre-wrap break-words">{text}</span>}
          <Time at={at} inverted>
            {delivered ? <CheckCheck className="size-3.5" /> : <Check className="size-3.5" />}
          </Time>
        </div>
      </div>
    </div>
  );
}

/** The agent's words: on the left, on the panel colour, with markdown. */
export function AgentBubble({
  text,
  at,
  children,
}: {
  text: string;
  at: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex pr-12">
      <div className="msg-text max-w-[min(620px,100%)] rounded-[20px] rounded-bl-md bg-bubble-in px-3.5 py-2 text-bubble-in-foreground shadow-bubble">
        <div className="[&_p]:my-1 [&_p:first-child]:mt-0 [&_ul]:my-1">
          <AgentText text={text} />
        </div>
        {children}
        <Time at={at} />
      </div>
    </div>
  );
}

/** A card the agent posts (a decision, a question, a result), as wide as a bubble can be. */
export function CardBubble({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className="flex pr-6 md:pr-12">
      <div
        className={cn(
          'w-full max-w-[min(620px,100%)] overflow-hidden rounded-[20px] rounded-bl-md bg-bubble-in text-bubble-in-foreground shadow-bubble',
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}

export function WorkingBubble({ text }: { text: string | null }) {
  return (
    <div className="flex pr-12">
      <div className="msg-text flex max-w-[min(560px,100%)] items-center gap-2.5 rounded-[20px] rounded-bl-md bg-bubble-in px-3.5 py-2.5 text-bubble-in-foreground shadow-bubble">
        <WorkingDots className="text-[var(--accent-color)]" />
        <span className="truncate text-muted-foreground">{text ?? 'Starting'}</span>
      </div>
    </div>
  );
}

/** Why a job ended without finishing, with Try again (messenger.md §5). */
export function SystemChip({
  text,
  tone,
  onRetry,
  retrying,
}: {
  text: string;
  tone: 'muted' | 'failed';
  onRetry?: () => void;
  retrying?: boolean;
}) {
  const Icon = tone === 'failed' ? CircleAlert : CircleStop;
  return (
    <div className="flex flex-col items-center gap-2 py-1.5">
      <span
        className={cn(
          'inline-flex max-w-[90%] items-start gap-1.5 rounded-2xl px-3 py-1.5 text-[13px] font-medium backdrop-blur-md',
          tone === 'failed' ? 'bg-failed/90 text-white' : 'bg-chip text-chip-foreground',
        )}
      >
        <Icon className="mt-0.5 size-3.5 shrink-0" />
        <span>{text}</span>
      </span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          disabled={retrying}
          className="inline-flex items-center gap-1.5 rounded-full bg-panel px-3.5 py-1.5 text-[13px] font-semibold text-[var(--accent-color)] shadow-bubble transition-transform hover:scale-[1.02] disabled:opacity-60"
        >
          <RotateCcw className="size-3.5" />
          {retrying ? 'Starting…' : 'Try again'}
        </button>
      )}
    </div>
  );
}
