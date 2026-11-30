'use client';

import type { RunEventView } from '@hikiuke/api-client/types';
import { cn } from 'cn';
import { BookOpen, ChevronDown, Globe, Search, ShieldAlert } from 'lucide-react';
import Image from 'next/image';
import { useState } from 'react';
import { RunTimeline } from '@/components/runs/run-timeline';
import { formatCost } from '@/lib/format';

interface Source {
  id: string;
  label: string;
  logo?: string;
  icon?: typeof Globe;
}

/** Each tool family shows the real logo of what it touched (Abu: "if you search Gmail, it should have that logo"). */
function sourceFor(tool: string): Source | null {
  if (tool.startsWith('gmail_') || tool.startsWith('send_email')) {
    return { id: 'gmail', label: 'Gmail', logo: '/logos/gmail.svg' };
  }
  if (tool.startsWith('calendar_')) {
    return { id: 'calendar', label: 'Google Calendar', logo: '/logos/googlecalendar.svg' };
  }
  if (tool.startsWith('drive_')) {
    return { id: 'drive', label: 'Google Drive', logo: '/logos/googledrive.svg' };
  }
  if (tool.startsWith('github_'))
    return { id: 'github', label: 'GitHub', logo: '/logos/github-light.svg' };
  if (tool.startsWith('slack_')) return { id: 'slack', label: 'Slack', logo: '/logos/slack.svg' };
  if (tool.startsWith('browser_')) return { id: 'browser', label: 'Hosted browser', icon: Globe };
  if (tool === 'papers_search')
    return { id: 'papers', label: 'arXiv and OpenAlex', icon: BookOpen };
  if (tool === 'web_search' || tool === 'read_page') {
    return { id: 'web', label: 'Web (Keenable)', icon: Search };
  }
  return null;
}

/**
 * The agent's steps folded into one line (Rusuban's "Checked 8 things"): how many things it did,
 * the logos of where it looked, and the full audit trail one tap away.
 */
export function StepsFold({
  events,
  summary,
  defaultOpen = false,
}: {
  events: RunEventView[];
  summary: string | null;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const calls = events.filter((e) => e.kind === 'called');
  const flagged = events.some((e) => e.kind === 'flag' || (e.kind === 'saw' && e.payload.flagged));
  const cost = events.reduce((sum, e) => sum + e.costMicros, 0);
  const sources = new Map<string, Source>();
  for (const call of calls) {
    const source = sourceFor(String(call.payload.tool ?? ''));
    if (source) sources.set(source.id, source);
  }
  const label =
    calls.length === 0
      ? 'Thought it through'
      : `Checked ${calls.length} ${calls.length === 1 ? 'thing' : 'things'}`;

  return (
    <div className="flex pr-6 md:pr-12">
      <div className="w-full max-w-[min(620px,100%)]">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-2 rounded-full bg-bubble-in py-1.5 pr-3 pl-1.5 text-[13.5px] text-bubble-in-foreground shadow-bubble transition-colors hover:bg-bubble-in/90"
          aria-expanded={open}
        >
          <span className="flex -space-x-1.5">
            {[...sources.values()].slice(0, 4).map((source) => (
              <span
                key={source.id}
                className="flex size-6 items-center justify-center rounded-full bg-white ring-2 ring-bubble-in dark:bg-[#2b2b30]"
                title={source.label}
              >
                {source.logo ? (
                  <Image src={source.logo} alt="" width={14} height={14} />
                ) : source.icon ? (
                  <source.icon className="size-3.5 text-[var(--accent-color)]" />
                ) : null}
              </span>
            ))}
            {sources.size === 0 && (
              <span className="flex size-6 items-center justify-center rounded-full bg-[var(--accent-color)]/15">
                <Search className="size-3.5 text-[var(--accent-color)]" />
              </span>
            )}
          </span>
          <span className="font-medium">{label}</span>
          {flagged && (
            <span className="inline-flex items-center gap-1 text-needs-you">
              <ShieldAlert className="size-3.5" />
              flagged
            </span>
          )}
          {cost > 0 && <span className="text-muted-foreground">· {formatCost(cost)}</span>}
          <ChevronDown
            className={cn(
              'size-4 text-muted-foreground transition-transform',
              open && 'rotate-180',
            )}
          />
        </button>
        {open && (
          <div className="mt-2 rounded-[20px] bg-bubble-in p-2 shadow-bubble">
            <RunTimeline events={events} summary={summary} />
          </div>
        )}
      </div>
    </div>
  );
}
