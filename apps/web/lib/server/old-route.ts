import type { Route } from 'next';
/** Old page URLs (before the messenger) forward to where the same thing lives now. */

import 'server-only';

import { redirect } from 'next/navigation';

type Search = Record<string, string | string[] | undefined>;

/** Keeps every query parameter (OAuth returns carry theirs) and adds `settings=<page>` if given. */
export function forward(path: string, search: Search, settings?: string): never {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (typeof value === 'string') params.set(key, value);
  }
  if (settings) params.set('settings', settings);
  const query = params.toString();
  redirect((query ? `${path}?${query}` : path) as Route);
}
