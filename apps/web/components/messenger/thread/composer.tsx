'use client';

import { ATTACHMENTS_ONLY_TEXT, type Attachment } from '@hikiuke/core/attachments';
import { useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import {
  ArrowUp,
  BookOpen,
  CalendarClock,
  Camera,
  Eye,
  GitPullRequest,
  Globe,
  Mail,
  Mic,
  Paperclip,
  PhoneCall,
  Plane,
  Plus,
} from 'lucide-react';
import {
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from 'react';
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
import { useSettingsStack } from '../settings/settings-context';
import { useVoice } from '../voice/voice-call';
import { PendingAttachments } from './pending-attachments';
import { ATTACH_ACCEPT, useAttachments } from './use-attachments';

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
  { icon: PhoneCall, label: 'Schedule a call', text: 'Call me at  tomorrow about ' },
] as const;

const MAX_ROWS_PX = 180;
const MIN_TEXT_CHARS = 2;

export function Composer({
  placeholder,
  onSend,
  sending,
  autoFocus,
  prefill,
}: {
  placeholder: string;
  onSend: (text: string, attachments: Attachment[]) => Promise<unknown>;
  sending: boolean;
  autoFocus?: boolean;
  /** Text put in the box from outside (a suggestion chip). */
  prefill?: { text: string; nonce: number } | null;
}) {
  const [text, setText] = useState('');
  const voice = useVoice();
  const user = useUser();
  const settings = useSettingsStack();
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
  const filePicker = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const files = useAttachments();
  const [dragging, setDragging] = useState(false);
  // Phones get "Take a photo" too: the paper is usually in your hand.
  const [touch, setTouch] = useState(false);
  useEffect(() => {
    setTouch(window.matchMedia('(pointer: coarse)').matches);
  }, []);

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

  const hasText = text.trim().length >= MIN_TEXT_CHARS;
  const ready = !sending && !files.uploading && (hasText || files.ready.length > 0);

  async function send() {
    if (!ready) return;
    const value = hasText ? text.trim() : ATTACHMENTS_ONLY_TEXT;
    setText(hasText ? '' : text);
    playSound('send');
    try {
      await onSend(value, files.ready);
      files.clear();
    } catch {
      if (hasText) setText(value);
    }
  }

  function onPaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    if (event.clipboardData.files.length === 0) return;
    event.preventDefault();
    files.add(event.clipboardData.files);
  }

  function onDragOver(event: DragEvent<HTMLDivElement>) {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    setDragging(true);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    if (event.dataTransfer.files.length === 0) return;
    event.preventDefault();
    setDragging(false);
    files.add(event.dataTransfer.files);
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
      <input
        ref={filePicker}
        type="file"
        multiple
        accept={ATTACH_ACCEPT}
        className="hidden"
        onChange={(event) => {
          if (event.target.files) files.add(event.target.files);
          event.target.value = '';
        }}
      />
      <input
        ref={camera}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(event) => {
          if (event.target.files) files.add(event.target.files);
          event.target.value = '';
        }}
      />
      {/* biome-ignore lint/a11y/noStaticElementInteractions: dropping files is a shortcut; the + menu does the same */}
      <div
        onDragOver={onDragOver}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={onDrop}
        className={cn(
          'flex min-w-0 flex-1 flex-col rounded-[26px] bg-panel shadow-float transition-shadow',
          dragging && 'ring-2 ring-[var(--accent-color)]',
        )}
      >
        <PendingAttachments items={files.items} onRemove={files.remove} />
        <div className="flex min-h-[52px] items-end gap-1 py-1.5 pr-2 pl-1.5">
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
              <DropdownMenuItem
                className="rounded-xl py-2"
                onSelect={() => filePicker.current?.click()}
              >
                <Paperclip className="text-[var(--accent-color)]" />
                Photo or file
              </DropdownMenuItem>
              {touch && (
                <DropdownMenuItem
                  className="rounded-xl py-2"
                  onSelect={() => camera.current?.click()}
                >
                  <Camera className="text-[var(--accent-color)]" />
                  Take a photo
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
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
              {apps.isSuccess && (
                <>
                  <DropdownMenuSeparator />
                  <div className="flex items-center justify-between pr-1">
                    <DropdownMenuLabel className="text-[12px] text-muted-foreground">
                      In your apps
                    </DropdownMenuLabel>
                    <DropdownMenuItem
                      className="size-7 justify-center rounded-full p-0 text-[var(--accent-color)]"
                      onSelect={() => settings.openSettings('apps')}
                      aria-label="Add more apps"
                      title="Add more apps"
                    >
                      <Plus className="size-4 text-[var(--accent-color)]" strokeWidth={2.5} />
                    </DropdownMenuItem>
                  </div>
                  {apps.data.length === 0 && (
                    <DropdownMenuItem
                      className="rounded-xl py-2"
                      onSelect={() => settings.openSettings('apps')}
                    >
                      <Plus className="text-[var(--accent-color)]" />
                      Connect an app
                    </DropdownMenuItem>
                  )}
                  {apps.data.map((app) => (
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
            onPaste={onPaste}
            placeholder={files.items.length > 0 ? 'Add a note, or just send' : placeholder}
            className="msg-text max-h-[180px] min-w-0 flex-1 resize-none bg-transparent py-2 outline-none placeholder:text-muted-foreground"
          />
        </div>
      </div>
      {voice.supported && text.trim().length === 0 && files.items.length === 0 ? (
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
