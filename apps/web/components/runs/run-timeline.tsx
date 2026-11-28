import type { RunEventView } from '@hikiuke/api-client/types';
import { cn } from 'cn';
import {
  CircleAlert,
  CircleCheck,
  CircleStop,
  CornerDownRight,
  Eye,
  Globe,
  type LucideIcon,
  Mail,
  MessageCircleQuestion,
  Play,
  Search,
  ShieldAlert,
  ShieldCheck,
  Stamp,
  Wrench,
} from 'lucide-react';
import { clockTime, formatCost } from '@/lib/format';

interface Source {
  title: string;
  url: string;
}

const TOOL_ICON: Record<string, LucideIcon> = {
  web_search: Search,
  read_page: Globe,
  gmail_search: Mail,
  gmail_read_thread: Mail,
  send_email_reply: Mail,
};

const STATUS_ICON: Record<string, LucideIcon> = {
  running: Play,
  succeeded: CircleCheck,
  stopped: CircleStop,
  failed: CircleAlert,
  error: CircleAlert,
};

interface Row {
  icon: LucideIcon;
  text: string;
  tone: 'default' | 'muted' | 'needs-you' | 'done' | 'failed' | 'running';
  detail?: React.ReactNode;
}

/** One audit event as one readable line. Returns null for bookkeeping rows nobody needs to read. */
function describe(event: RunEventView, summary: string | null): Row | null {
  const text = event.payload.text ?? '';
  switch (event.kind) {
    case 'status': {
      const status = String(event.payload.status ?? '');
      // The closing summary has its own card above the timeline.
      if (status === 'succeeded') return { icon: CircleCheck, text: 'Finished', tone: 'done' };
      return {
        icon: STATUS_ICON[status] ?? Play,
        text,
        tone:
          status === 'failed' || status === 'error'
            ? 'failed'
            : status === 'stopped'
              ? 'muted'
              : 'default',
      };
    }
    case 'called': {
      const tool = String(event.payload.tool ?? '');
      return { icon: TOOL_ICON[tool] ?? Wrench, text, tone: 'default' };
    }
    case 'got': {
      const sources = (event.payload.sources as Source[] | undefined) ?? [];
      return {
        icon: CornerDownRight,
        text,
        tone: 'muted',
        detail: sources.length ? (
          <ul className="mt-1.5 space-y-1">
            {sources.map((s) => (
              <li key={s.url} className="truncate">
                <a
                  href={s.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                >
                  {s.title || s.url}
                </a>
              </li>
            ))}
          </ul>
        ) : null,
      };
    }
    case 'saw': {
      const source = String(event.payload.source ?? 'content');
      const flagged = Boolean(event.payload.flagged);
      if (flagged) {
        return {
          icon: ShieldAlert,
          text: `Screened the ${source}: it contains instructions for an assistant`,
          tone: 'needs-you',
        };
      }
      if (event.payload.aimedAtAgents) {
        return {
          icon: Eye,
          text: `Screened the ${source}: a harmless note for AI tools (${String(event.payload.note ?? '')}), used as information only`,
          tone: 'muted',
        };
      }
      return {
        icon: Eye,
        text: `Screened the ${source} for hidden instructions: none`,
        tone: 'muted',
      };
    }
    case 'session':
      return {
        icon: Globe,
        text,
        tone: event.payload.status === 'owner_in_control' ? 'needs-you' : 'muted',
      };
    case 'flag':
      return { icon: ShieldAlert, text, tone: 'needs-you' };
    case 'policy': {
      const outcome = String(event.payload.outcome ?? '');
      return {
        icon: outcome === 'blocked' ? ShieldAlert : ShieldCheck,
        text,
        tone: outcome === 'blocked' ? 'failed' : outcome === 'ask' ? 'needs-you' : 'muted',
      };
    }
    case 'approval': {
      const status = String(event.payload.status ?? '');
      const tone =
        status === 'done'
          ? 'done'
          : status === 'pending'
            ? 'needs-you'
            : status === 'not_run' || status === 'declined'
              ? 'failed'
              : 'default';
      return { icon: Stamp, text, tone };
    }
    case 'question':
      return { icon: MessageCircleQuestion, text, tone: 'needs-you' };
    case 'decided':
      // Only the model's own words; "Next: tool" rows repeat the call rows below them.
      if (!text || text.startsWith('Next:') || text === 'Thinking' || text === summary) return null;
      return { icon: CornerDownRight, text, tone: 'muted' };
    default:
      return text ? { icon: CornerDownRight, text, tone: 'muted' } : null;
  }
}

const TONE_CLASS: Record<Row['tone'], string> = {
  default: 'text-foreground',
  muted: 'text-muted-foreground',
  'needs-you': 'text-needs-you',
  done: 'text-done',
  failed: 'text-failed',
  running: 'text-running',
};

/**
 * The run's audit trail as it happens: what the agent saw, decided, called and got back, each
 * policy check and approval, in plain words with the time and model cost (stack-runtime.md §1).
 */
export function RunTimeline({
  events,
  summary,
}: {
  events: RunEventView[];
  summary: string | null;
}) {
  const rows = events
    .map((event) => ({ event, row: describe(event, summary) }))
    .filter((r): r is { event: RunEventView; row: Row } => r.row !== null);

  return (
    <ol className="relative space-y-0.5">
      {rows.map(({ event, row }, index) => {
        const Icon = row.icon;
        return (
          <li
            key={event.seq}
            className="group relative flex gap-3 rounded-lg px-2 py-1.5 hover:bg-secondary/50"
          >
            {index < rows.length - 1 && (
              <span
                aria-hidden="true"
                className="absolute top-7 bottom-[-6px] left-[17px] w-px bg-border"
              />
            )}
            <span
              className={cn(
                'relative z-10 mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-card',
                TONE_CLASS[row.tone],
              )}
            >
              <Icon className="size-3.5" />
            </span>
            <div className="min-w-0 flex-1 text-[13.5px] leading-6">
              <p className={cn('break-words', TONE_CLASS[row.tone])}>
                {row.text}
                {event.untrusted && event.kind === 'saw' ? (
                  <span className="ml-2 rounded border border-border px-1 font-mono text-[10px] text-text-3">
                    external
                  </span>
                ) : null}
              </p>
              {row.detail ? <div className="text-[12.5px]">{row.detail}</div> : null}
            </div>
            <span className="mt-0.5 shrink-0 text-right font-mono text-[11px] leading-5 text-text-3 tabular-nums">
              {clockTime(event.createdAt)}
              {event.costMicros > 0 ? (
                <span className="hidden sm:inline"> · {formatCost(event.costMicros)}</span>
              ) : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
