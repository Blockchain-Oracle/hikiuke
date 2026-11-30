'use client';

import { useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import {
  ArrowUp,
  BookOpen,
  CalendarClock,
  Eye,
  GitPullRequest,
  Globe,
  Mail,
  Mic,
  Plane,
  Plus,
} from 'lucide-react';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { useUser } from '@/components/shell/user-context';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { playSound } from '@/lib/sounds';
import { useVoice } from '../voice/voice-call';

/** Ways to start, each a sentence to finish rather than a form (Abu: "not a form"). */
const STARTERS = [
  { icon: BookOpen, label: 'Research a question', text: 'Research and cite sources: ' },
  { icon: Globe, label: 'Browse and do', text: 'Go to the website and ' },
  { icon: Eye, label: 'Watch a page or price', text: 'Check this page and tell me if ' },
  { icon: Plane, label: 'Plan a trip', text: 'Find flights from  to  on  under ' },
  {
    icon: GitPullRequest,
    label: 'Review a pull request',
    text: 'Review the latest pull request on ',
  },
  { icon: Mail, label: 'Draft an email', text: 'Draft a reply to ' },
  { icon: CalendarClock, label: 'Find a meeting time', text: 'Find a time this week for ' },
] as const;

const MAX_ROWS_PX = 180;

export function Composer({
  placeholder,
  onSend,
  sending,
  autoFocus,
  prefill,
}: {
  placeholder: string;
  onSend: (text: string) => Promise<unknown>;
  sending: boolean;
  autoFocus?: boolean;
  /** Text put in the box from outside (a suggestion chip). */
  prefill?: { text: string; nonce: number } | null;
}) {
  const [text, setText] = useState('');
  const voice = useVoice();
  const user = useUser();
  // Connected apps for the menu, fetched the first time the menu opens.
  const [menuOpened, setMenuOpened] = useState(false);
  const apps = useQuery({
    queryKey: [user.id, 'apps', 'connected'],
    queryFn: async () => {
      const response = await fetch('/api/v1/apps?connected=1');
      if (!response.ok) return [];
      return (
        (await response.json()) as {
          apps: Array<{ slug: string; name: string; logo: string | null }>;
        }
      ).apps;
    },
    enabled: menuOpened,
    staleTime: 5 * 60_000,
  });
  const box = useRef<HTMLTextAreaElement>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: grows the box whenever the text changes
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, MAX_ROWS_PX)}px`;
  }, [text]);

  useEffect(() => {
    if (!prefill) return;
    setText(prefill.text);
    box.current?.focus();
  }, [prefill]);

  useEffect(() => {
    if (autoFocus) box.current?.focus();
  }, [autoFocus]);

  const ready = text.trim().length >= 2 && !sending;

  async function send() {
    if (!ready) return;
    const value = text.trim();
    setText('');
    playSound('send');
    try {
      await onSend(value);
    } catch {
      setText(value);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send();
    }
  }

  function start(starter: string) {
    setText(starter);
    requestAnimationFrame(() => {
      const el = box.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(starter.length, starter.length);
    });
  }

  return (
    <div className="flex items-end gap-2">
      <div className="flex min-h-[52px] flex-1 items-end gap-1 rounded-[26px] bg-panel py-1.5 pr-2 pl-1.5 shadow-float">
        <DropdownMenu onOpenChange={(open) => open && setMenuOpened(true)}>
          <DropdownMenuTrigger
            className="flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-[var(--accent-color)]"
            aria-label="Start something"
          >
            <Plus className="size-5.5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side="top"
            align="start"
            className="glass w-64 rounded-2xl p-1.5 shadow-float"
          >
            <DropdownMenuLabel className="text-[12px] text-muted-foreground">
              Start with
            </DropdownMenuLabel>
            {STARTERS.map((s) => (
              <DropdownMenuItem
                key={s.label}
                className="rounded-xl py-2"
                onSelect={() => start(s.text)}
              >
                <s.icon className="text-[var(--accent-color)]" />
                {s.label}
              </DropdownMenuItem>
            ))}
            {(apps.data ?? []).length > 0 && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-[12px] text-muted-foreground">
                  In your apps
                </DropdownMenuLabel>
                {(apps.data ?? []).map((app) => (
                  <DropdownMenuItem
                    key={app.slug}
                    className="rounded-xl py-2"
                    onSelect={() => start(`In ${app.name}, `)}
                  >
                    {app.logo ? (
                      // biome-ignore lint/performance/noImgElement: logos come from Composio's CDN
                      <img src={app.logo} alt="" className="size-4 rounded-sm" />
                    ) : null}
                    {app.name}
                  </DropdownMenuItem>
                ))}
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        <textarea
          ref={box}
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          className="msg-text max-h-[180px] min-w-0 flex-1 resize-none bg-transparent py-2 outline-none placeholder:text-muted-foreground"
        />
      </div>
      {voice.supported && text.trim().length === 0 ? (
        <button
          type="button"
          onClick={voice.startCall}
          className="flex size-[52px] shrink-0 items-center justify-center rounded-full bg-[var(--accent-color)] text-white shadow-float transition-transform hover:scale-105 active:scale-95"
          aria-label="Call Hikiuke"
          title="Talk to Hikiuke: a voice call"
        >
          <Mic className="size-5.5" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void send()}
          disabled={!ready}
          className={cn(
            'flex size-[52px] shrink-0 items-center justify-center rounded-full shadow-float transition-all',
            ready
              ? 'bg-[var(--accent-color)] text-white hover:scale-105 active:scale-95'
              : 'bg-panel text-muted-foreground',
          )}
          aria-label="Send"
        >
          <ArrowUp className="size-5.5" strokeWidth={2.5} />
        </button>
      )}
    </div>
  );
}
