'use client';

import { cn } from 'cn';
import { Globe, Hand, MonitorPlay, Undo2 } from 'lucide-react';
import {
  type FormEvent,
  type MouseEvent,
  useEffect,
  useRef,
  useState,
  type WheelEvent,
} from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';

/** The hosted browser's viewport (Solari session), used to map clicks on the picture. */
const VIEWPORT = { width: 1280, height: 800 };
const SCROLL_THROTTLE_MS = 150;

interface Frame {
  seq: number;
  jpeg: string;
  url: string;
  controller: 'agent' | 'owner';
}

async function send(runId: string, body: Record<string, unknown>) {
  const response = await fetch(`/api/v1/runs/${runId}/live`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.error?.message ?? 'The browser did not respond.');
  }
}

/**
 * Watch the agent's hosted browser live, take over, and hand back (flows.md §3). While you have
 * control the agent waits, and what you type goes straight to the page. Frames come from our own
 * relay, at most four a second, newest only.
 */
export function LiveBrowser({ runId }: { runId: string }) {
  const [frame, setFrame] = useState<Frame | null>(null);
  const [closed, setClosed] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const lastScroll = useRef(0);
  const owner = frame?.controller === 'owner';

  useEffect(() => {
    const source = new EventSource(`/api/v1/runs/${runId}/live`);
    source.addEventListener('frame', (event) => {
      setClosed(false);
      setFrame(JSON.parse((event as MessageEvent<string>).data) as Frame);
    });
    source.addEventListener('closed', () => setClosed(true));
    return () => source.close();
  }, [runId]);

  async function act(body: Record<string, unknown>, done?: string) {
    setBusy(true);
    try {
      await send(runId, body);
      if (done) toast(done);
    } catch (error) {
      toast.error("That didn't reach the browser", {
        description: error instanceof Error ? error.message : '',
      });
    } finally {
      setBusy(false);
    }
  }

  function onClick(event: MouseEvent<HTMLImageElement>) {
    if (!owner) return;
    const box = event.currentTarget.getBoundingClientRect();
    const x = Math.round(((event.clientX - box.left) / box.width) * VIEWPORT.width);
    const y = Math.round(((event.clientY - box.top) / box.height) * VIEWPORT.height);
    void act({ action: 'click', x, y });
  }

  function onWheel(event: WheelEvent<HTMLImageElement>) {
    if (!owner || Date.now() - lastScroll.current < SCROLL_THROTTLE_MS) return;
    lastScroll.current = Date.now();
    void act({ action: 'scroll', deltaY: Math.round(event.deltaY) });
  }

  function onType(event: FormEvent) {
    event.preventDefault();
    if (!text) return;
    void act({ action: 'type', text });
    setText('');
  }

  if (closed && !frame) return null;

  return (
    <div
      className={cn(
        'overflow-hidden rounded-xl border bg-card',
        owner ? 'border-needs-you/50' : 'border-border',
      )}
    >
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <Globe className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-muted-foreground">
          {frame?.url ?? 'Opening the browser…'}
        </span>
        <span className="hidden shrink-0 text-[11px] text-text-3 sm:inline">Hosted by Solari</span>
        {frame &&
          !closed &&
          (owner ? (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() =>
                act(
                  { action: 'hand_back' },
                  'Handed back. Hikiuke reads the page again before carrying on.',
                )
              }
            >
              <Undo2 data-icon="inline-start" />
              Hand back
            </Button>
          ) : (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() =>
                act({ action: 'take_over' }, 'You have control. Hikiuke waits for you.')
              }
            >
              <Hand data-icon="inline-start" />
              Take over
            </Button>
          ))}
      </div>
      {owner && (
        <p className="border-b border-needs-you/30 bg-needs-you/10 px-3 py-1.5 text-[12px] text-needs-you">
          You have control. Click and scroll on the picture; what you type goes straight to the
          page. Hikiuke waits until you hand back.
        </p>
      )}
      <div className="relative bg-secondary/40">
        {frame ? (
          // biome-ignore lint/performance/noImgElement: frames are live JPEG data URLs, not optimisable assets.
          // biome-ignore lint/a11y/useKeyWithClickEvents: a remote screen; keyboard input goes through the Type field below.
          <img
            src={`data:image/jpeg;base64,${frame.jpeg}`}
            alt={`The hosted browser showing ${frame.url}`}
            onClick={onClick}
            onWheel={onWheel}
            className={cn('block aspect-[16/10] w-full object-contain', owner && 'cursor-pointer')}
          />
        ) : (
          <div className="flex aspect-[16/10] items-center justify-center text-[13px] text-muted-foreground">
            <MonitorPlay className="mr-2 size-4" />
            {closed
              ? 'The browser is closed. Its steps are in Replay below.'
              : 'Waiting for the first picture…'}
          </div>
        )}
        {closed && frame && (
          <span className="absolute top-2 right-2 rounded-full bg-card/90 px-2 py-0.5 text-[11px] text-muted-foreground">
            Closed
          </span>
        )}
      </div>
      {owner && (
        <form onSubmit={onType} className="flex gap-2 border-t border-border p-2">
          <input
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Type into the page"
            aria-label="Type into the page"
            className="h-8 min-w-0 flex-1 rounded-md border border-border bg-background px-2 text-[13px] outline-none focus:border-edge-strong"
          />
          <Button type="submit" size="sm" variant="outline" disabled={busy || !text}>
            Type
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => act({ action: 'key', key: 'Enter' })}
          >
            Enter
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => act({ action: 'key', key: 'Tab' })}
          >
            Tab
          </Button>
        </form>
      )}
    </div>
  );
}
