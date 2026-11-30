/**
 * Scholarly search (PLAN S05): arXiv for preprints and OpenAlex for published work, both open and
 * keyless. Results carry real links (the abstract page and the PDF when there is one). Titles and
 * abstracts are other people's text: callers fence them as untrusted.
 */

import { parseDocument } from 'htmlparser2';

const ARXIV_URL = 'https://export.arxiv.org/api/query';
const OPENALEX_URL = 'https://api.openalex.org/works';
const ABSTRACT_MAX_CHARS = 900;
const REQUEST_TIMEOUT_MS = 15_000;
const USER_AGENT = 'Hikiuke/1.0 (research assistant)';

export interface Paper {
  readonly title: string;
  readonly authors: readonly string[];
  /** YYYY-MM-DD */
  readonly published: string;
  readonly url: string;
  readonly pdf: string | null;
  readonly abstract: string;
  readonly source: 'arXiv' | 'OpenAlex';
  readonly venue: string | null;
}

function clean(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

interface XmlNode {
  name?: string;
  children?: XmlNode[];
  data?: string;
  attribs?: Record<string, string>;
}

function textOf(node: XmlNode | undefined): string {
  if (!node) return '';
  if (node.data !== undefined) return node.data;
  return (node.children ?? []).map(textOf).join('');
}

function childrenNamed(node: XmlNode, name: string): XmlNode[] {
  return (node.children ?? []).filter((c) => c.name === name);
}

/** Every word must match ("all:a AND all:b"); short filler words are dropped. */
function arxivQuery(query: string): string {
  const words = query
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
  return words.map((w) => `all:${w}`).join(' AND ') || `all:${query}`;
}

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'how',
  'what',
  'new',
  'recent',
  'papers',
  'paper',
  'about',
  'from',
  'into',
  'that',
  'this',
]);

export async function searchArxiv(query: string, max: number, newest = false): Promise<Paper[]> {
  const params = new URLSearchParams({
    search_query: arxivQuery(query),
    sortBy: newest ? 'submittedDate' : 'relevance',
    sortOrder: 'descending',
    max_results: String(max),
  });
  const response = await fetch(`${ARXIV_URL}?${params}`, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`arXiv answered ${response.status}`);
  const doc = parseDocument(await response.text(), { xmlMode: true }) as unknown as XmlNode;
  const feed = (doc.children ?? []).find((c) => c.name === 'feed');
  if (!feed) return [];
  return childrenNamed(feed, 'entry').map((entry) => {
    const links = childrenNamed(entry, 'link');
    const pdf = links.find((l) => l.attribs?.title === 'pdf')?.attribs?.href ?? null;
    const id = clean(textOf(childrenNamed(entry, 'id')[0]));
    return {
      title: clean(textOf(childrenNamed(entry, 'title')[0])),
      authors: childrenNamed(entry, 'author').map((a) =>
        clean(textOf(childrenNamed(a, 'name')[0])),
      ),
      published: clean(textOf(childrenNamed(entry, 'published')[0])).slice(0, 10),
      url: id.replace('http://', 'https://'),
      pdf: pdf?.replace('http://', 'https://') ?? null,
      abstract: clean(textOf(childrenNamed(entry, 'summary')[0])).slice(0, ABSTRACT_MAX_CHARS),
      source: 'arXiv' as const,
      venue: 'arXiv',
    };
  });
}

interface OpenAlexWork {
  title?: string;
  publication_date?: string;
  doi?: string | null;
  id?: string;
  authorships?: Array<{ author?: { display_name?: string } }>;
  primary_location?: { source?: { display_name?: string } | null; pdf_url?: string | null } | null;
  open_access?: { oa_url?: string | null };
  abstract_inverted_index?: Record<string, number[]> | null;
}

/** OpenAlex stores abstracts as word → positions; put the words back in order. */
function invertedToText(index: Record<string, number[]> | null | undefined): string {
  if (!index) return '';
  const words: string[] = [];
  for (const [word, positions] of Object.entries(index)) {
    for (const p of positions) words[p] = word;
  }
  return words.filter(Boolean).join(' ');
}

export async function searchOpenAlex(query: string, max: number, since?: string): Promise<Paper[]> {
  const params = new URLSearchParams({
    search: query,
    sort: 'publication_date:desc',
    'per-page': String(max),
  });
  if (since) params.set('filter', `from_publication_date:${since}`);
  const response = await fetch(`${OPENALEX_URL}?${params}`, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`OpenAlex answered ${response.status}`);
  const body = (await response.json()) as { results?: OpenAlexWork[] };
  return (body.results ?? [])
    .filter((w) => w.title)
    .map((w) => ({
      title: clean(w.title ?? ''),
      authors: (w.authorships ?? []).map((a) => a.author?.display_name ?? '').filter(Boolean),
      published: w.publication_date ?? '',
      url: w.doi ?? w.id ?? '',
      pdf: w.primary_location?.pdf_url ?? w.open_access?.oa_url ?? null,
      abstract: invertedToText(w.abstract_inverted_index).slice(0, ABSTRACT_MAX_CHARS),
      source: 'OpenAlex' as const,
      venue: w.primary_location?.source?.display_name ?? null,
    }));
}

/** Both sources, newest first, the same paper only once (by title). */
export async function searchPapers(
  query: string,
  options: { max: number; since?: string },
): Promise<{ papers: Paper[]; checked: string[]; failed: string[] }> {
  const [arxiv, openalex] = await Promise.allSettled([
    searchArxiv(query, options.max, Boolean(options.since)),
    searchOpenAlex(query, options.max, options.since),
  ]);
  const checked: string[] = [];
  const failed: string[] = [];
  const all: Paper[] = [];
  for (const [name, result] of [
    ['arXiv', arxiv],
    ['OpenAlex', openalex],
  ] as const) {
    if (result.status === 'fulfilled') {
      checked.push(name);
      all.push(...result.value);
    } else failed.push(name);
  }
  const seen = new Set<string>();
  const papers = all
    .filter((p) => !options.since || !p.published || p.published >= options.since)
    .filter((p) => {
      const key = p.title.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => b.published.localeCompare(a.published));
  return { papers, checked, failed };
}
