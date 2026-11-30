'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { Check, Search } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useUser } from '@/components/shell/user-context';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/web-api';

interface CatalogueApp {
  slug: string;
  name: string;
  logo: string | null;
  description: string;
  categories: string[];
  toolsCount: number;
  /** 'key': the person pastes their own API key on Composio's page, which says where to find it. */
  auth: 'managed' | 'key' | 'none';
  connected: boolean;
  accountLabel: string | null;
}

/** The five with their own routines are listed above this catalogue. */
const LISTED_ABOVE = new Set(['gmail', 'googlecalendar', 'googledrive', 'slack', 'github']);
const SHOWN_BEFORE_SEARCH = 24;
const SKELETONS = ['a', 'b', 'c', 'd', 'e', 'f'];

function Logo({ app }: { app: CatalogueApp }) {
  return app.logo ? (
    // biome-ignore lint/performance/noImgElement: logos come from Composio's CDN at any size
    <img
      src={app.logo}
      alt=""
      className="size-9 shrink-0 rounded-xl bg-white object-contain p-1.5 ring-1 ring-black/5"
      loading="lazy"
    />
  ) : (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-foreground/[0.08] text-[14px] font-semibold">
      {app.name.slice(0, 1)}
    </span>
  );
}

/**
 * Any app, not a fixed list (Abu, Nov 30): Composio's catalogue with real logos and search.
 * Connect opens the app's own sign-in, or for apps that use an API key, Composio's page where the
 * person pastes their own key; either way it comes straight back here.
 */
const FOCUS_AFTER_SLIDE_MS = 320;

/** `autoFocus` when it's opened to add an app, so you can type the app's name straight away. */
export function AppCatalogue({ autoFocus }: { autoFocus?: boolean } = {}) {
  const user = useUser();
  const [query, setQuery] = useState('');
  const search = useRef<HTMLInputElement>(null);
  // Opened from "Add more apps": you came here to type an app's name.
  // A menu that opened this page hands focus back to its own button as it closes, so wait for
  // the page to finish sliding in.
  useEffect(() => {
    if (!autoFocus) return;
    const timer = setTimeout(() => search.current?.focus(), FOCUS_AFTER_SLIDE_MS);
    return () => clearTimeout(timer);
  }, [autoFocus]);
  const deferred = useDeferredValue(query);
  const { data, isPending, isError } = useQuery({
    queryKey: [user.id, 'apps'],
    queryFn: async () => {
      const response = await fetch('/api/v1/apps');
      if (!response.ok) throw new Error('apps');
      return ((await response.json()) as { apps: CatalogueApp[] }).apps;
    },
    staleTime: 5 * 60_000,
  });
  const connect = useMutation({
    mutationFn: (slug: string) => api.connect(slug),
    onSuccess: ({ redirectUrl }) => window.location.assign(redirectUrl),
    onError: (error) => toast.error("Couldn't start connecting", { description: error.message }),
  });

  const apps = useMemo(() => {
    const all = (data ?? []).filter((a) => !LISTED_ABOVE.has(a.slug));
    const q = deferred.trim().toLowerCase();
    if (!q) return all.slice(0, SHOWN_BEFORE_SEARCH);
    return all.filter((a) =>
      `${a.name} ${a.description} ${a.categories.join(' ')}`.toLowerCase().includes(q),
    );
  }, [data, deferred]);
  const total = (data ?? []).length;

  return (
    <div className="space-y-2">
      <p className="px-3 text-[13px] font-medium text-muted-foreground">
        More apps{total ? ` · ${total} you can connect` : ''}
      </p>
      <label className="mx-1 flex h-10 items-center gap-2 rounded-full bg-foreground/[0.06] px-3.5 focus-within:ring-2 focus-within:ring-[var(--accent-color)]/50">
        <Search className="size-4 shrink-0 text-muted-foreground" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          ref={search}
          placeholder="Notion, Linear, HubSpot, Outlook…"
          className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground"
        />
      </label>
      <div className="overflow-hidden rounded-2xl bg-panel-raised">
        {isPending ? (
          <div className="space-y-2 p-3">
            {SKELETONS.map((k) => (
              <Skeleton key={k} className="h-12 rounded-xl" />
            ))}
          </div>
        ) : isError ? (
          <p className="p-4 text-[14px] text-muted-foreground">
            Couldn't load the list of apps just now. Open this page again in a moment.
          </p>
        ) : apps.length === 0 ? (
          <p className="p-4 text-[14px] text-muted-foreground">Nothing matches “{deferred}”.</p>
        ) : (
          <ul>
            {apps.map((app) => (
              <li
                key={app.slug}
                className="flex items-center gap-3 border-b border-border px-3 py-2.5 last:border-0"
              >
                <Logo app={app} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-[14.5px] font-medium">
                    <span className="truncate">{app.name}</span>
                    {app.auth === 'key' && !app.connected && (
                      <span
                        className="shrink-0 rounded-full bg-foreground/[0.07] px-1.5 py-px text-[10.5px] font-semibold text-muted-foreground"
                        title="Connects with your own API key for this app. Composio's page says where to find it."
                      >
                        Your key
                      </span>
                    )}
                  </p>
                  <p className="truncate text-[12.5px] text-muted-foreground">
                    {app.connected
                      ? `Connected${app.accountLabel ? ` as ${app.accountLabel}` : ''}`
                      : app.description || app.categories.join(', ')}
                  </p>
                </div>
                {app.auth === 'none' ? (
                  <span className="shrink-0 text-[12px] text-muted-foreground">Ready</span>
                ) : app.connected ? (
                  <span className="flex shrink-0 items-center gap-1 text-[12.5px] font-medium text-done">
                    <Check className="size-3.5" />
                    On
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={connect.isPending}
                    onClick={() => connect.mutate(app.slug)}
                    className={cn(
                      'shrink-0 rounded-full bg-[var(--accent-color)] px-3 py-1.5 text-[12.5px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50',
                    )}
                  >
                    {connect.isPending && connect.variables === app.slug
                      ? 'Opening…'
                      : app.auth === 'key'
                        ? 'Add your key'
                        : 'Connect'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      {!deferred && total > SHOWN_BEFORE_SEARCH && (
        <p className="px-3 text-[12.5px] text-muted-foreground">
          Showing the most used. Search to find any of the {total}.
        </p>
      )}
    </div>
  );
}
