'use client';

import type { AgentNoteView } from '@hikiuke/api-client/types';
import { ChevronDown, Inbox } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { AgentBubble } from './bubbles';
import { SuggestionCards } from './suggestion-cards';

interface CallLine {
  role: 'owner' | 'agent';
  text: string;
}

interface FiledEntry {
  subject: string;
  from: string | null;
  category: string;
  reason: string;
}

/** A note the agent posted in its own thread: a brief, something worth telling, filed mail. */
export function NoteBubble({ note }: { note: AgentNoteView }) {
  const [open, setOpen] = useState(false);
  const filed = (note.data.items as FiledEntry[] | undefined) ?? [];
  const transcript = (note.data.transcript as CallLine[] | undefined) ?? [];
  return (
    <AgentBubble text={note.body} at={note.createdAt}>
      {note.kind === 'filed' && filed.length > 0 && (
        <div className="mt-2">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--accent-color)]"
          >
            <Inbox className="size-3.5" />
            {open ? 'Hide the list' : `See all ${filed.length}`}
            <ChevronDown className={`size-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
          {open && (
            <ul className="mt-2 space-y-1.5 border-t border-border pt-2">
              {filed.map((item) => (
                <li
                  key={`${item.subject}-${item.from}-${item.reason}`}
                  className="text-[13px] leading-snug"
                >
                  <span className="font-medium">{item.subject}</span>
                  {item.from && <span className="text-muted-foreground"> · {item.from}</span>}
                  <span className="block text-[12px] text-muted-foreground">{item.reason}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {note.kind === 'suggestion' && Array.isArray(note.data.suggestions) && (
        <SuggestionCards
          suggestions={
            note.data.suggestions as Parameters<typeof SuggestionCards>[0]['suggestions']
          }
        />
      )}
      {note.kind === 'call' && transcript.length > 0 && (
        <div className="mt-2">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--accent-color)]"
          >
            {open ? 'Hide the transcript' : 'Read the transcript'}
            <ChevronDown className={`size-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
          {open && (
            <ol className="mt-2 space-y-1.5 border-t border-border pt-2 text-[13.5px] leading-snug">
              {transcript.map((line, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: a transcript line's place is its identity
                <li key={i}>
                  <span className="font-semibold">
                    {line.role === 'owner' ? 'You' : 'Hikiuke'}:{' '}
                  </span>
                  {line.text}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
      {note.threadId && note.kind !== 'filed' && (
        <Link
          href={`/t/${note.threadId}`}
          className="mt-2 inline-block text-[13px] font-semibold text-[var(--accent-color)] hover:underline"
        >
          Open the thread
        </Link>
      )}
    </AgentBubble>
  );
}
