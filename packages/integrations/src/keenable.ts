/**
 * Keenable: web search and page reading for every job (integrations/keenable.md).
 * Results are external content; callers fence them as untrusted before the model sees them.
 */

import { Keenable } from 'keenable';

const REQUEST_TIMEOUT_MS = 20_000;
const SEARCH_MAX_RESULTS = 6;
const SEARCH_CONTEXT_MAX_CHARS = 9_000;
const SEARCH_SNIPPET_MAX_CHARS = 1_400;
const PAGE_MAX_CHARS = 24_000;
const CLIENT_SOURCE = 'hikiuke';

let client: Keenable | null = null;

function keenable(): Keenable {
  client ??= new Keenable({
    apiKey: process.env.KEENABLE_API_KEY || undefined,
    timeoutMs: REQUEST_TIMEOUT_MS,
    clientSource: CLIENT_SOURCE,
  });
  return client;
}

export interface WebSource {
  readonly title: string;
  readonly url: string;
}

export interface SearchOutcome {
  /** Numbered, citable text: `[1] title (url)` then the page text. */
  readonly context: string;
  readonly sources: readonly WebSource[];
}

export async function searchWeb(query: string): Promise<SearchOutcome> {
  const response = await keenable().search(query, { maxResults: SEARCH_MAX_RESULTS });
  const options = { maxChars: SEARCH_CONTEXT_MAX_CHARS, maxSnippetChars: SEARCH_SNIPPET_MAX_CHARS };
  return {
    context: response.toContext(options),
    sources: response.cited(options).map((r) => ({ title: r.title, url: r.url })),
  };
}

export interface PageOutcome {
  readonly url: string;
  readonly title: string;
  readonly content: string;
  readonly error: string | null;
}

export async function readPage(url: string): Promise<PageOutcome> {
  const response = await keenable().fetch(url, { maxChars: PAGE_MAX_CHARS });
  const page = response.results[0];
  if (!page) return { url, title: url, content: '', error: 'No page came back.' };
  const failure = (page as { error?: { message?: string; error?: string } }).error;
  if (failure) {
    return {
      url,
      title: url,
      content: '',
      error: failure.message ?? failure.error ?? 'Could not read it.',
    };
  }
  return { url: page.url, title: page.title || page.url, content: page.content, error: null };
}
