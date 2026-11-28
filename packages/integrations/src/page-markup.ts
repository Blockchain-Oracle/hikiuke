/**
 * What a web page carries that a reader doesn't see: comments, hidden elements, alt and title
 * text, meta and data attributes, and base64 strings that decode to words. Page readers and the
 * accessibility tree drop all of these, so on their own they never reach the instruction screen.
 * This finds the parts of the markup the visible text doesn't contain, so they get screened too.
 */

import { Parser } from 'htmlparser2';

const MARKUP_MAX_CHARS = 1_500_000;
const HIDDEN_TEXT_MAX_CHARS = 8_000;
/** A piece needs this many real words (4+ letters, space-separated) to be worth screening. */
const MIN_WORDS = 3;
/** A piece counts as shown when at least half of its words appear in the visible text. */
const SHOWN_SHARE = 0.5;
const PRINTABLE_SHARE = 0.9;
/** Most tokens must be plain words, so class lists, ids and code are left out. */
const WORDY_SHARE = 0.6;

const CONTENT_WORD = /[\p{L}\p{N}][\p{L}\p{N}'’-]{3,}/gu;
const BASE64_RUN = /[A-Za-z0-9+/_-]{24,}={0,2}/g;
const PRINTABLE = /[\p{L}\p{N}\p{P}\p{Zs}\n\t]/u;
/** Letters with inner apostrophes or hyphens, then closing punctuation. Each part is unambiguous, so it runs in linear time. */
const PLAIN_WORD = /^[("'“‘[]?\p{L}+(?:['’-]\p{L}+)*[.,:;!?)"”\]]*$/u;
/** Longer tokens are never plain words, and are skipped before any pattern runs. */
const MAX_WORD_CHARS = 64;

/** Their contents are code or styling, not words for a person. */
const SKIPPED = new Set(['script', 'style', 'svg', 'math']);
/** Text inside these is a block of its own. */
const BLOCKS = new Set([
  'address',
  'article',
  'aside',
  'blockquote',
  'br',
  'button',
  'caption',
  'dd',
  'details',
  'div',
  'dl',
  'dt',
  'figcaption',
  'figure',
  'footer',
  'form',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hr',
  'label',
  'li',
  'main',
  'nav',
  'noscript',
  'ol',
  'option',
  'p',
  'pre',
  'section',
  'summary',
  'table',
  'td',
  'template',
  'th',
  'title',
  'tr',
  'ul',
]);
const TEXT_ATTRIBUTES: Record<string, Kind> = {
  alt: 'alt',
  title: 'title',
  'aria-label': 'label',
  'aria-description': 'label',
  placeholder: 'label',
};

type Kind = 'text' | 'comment' | 'alt' | 'title' | 'label' | 'meta' | 'data' | 'decoded';

const LABELS: Record<Kind, string> = {
  text: 'Left out by the reader',
  comment: 'HTML comment',
  alt: 'Image alt text',
  title: 'Title attribute',
  label: 'Label attribute',
  meta: 'Meta tag',
  data: 'Data attribute',
  decoded: 'Decoded from base64',
};

interface Segment {
  readonly kind: Kind;
  readonly text: string;
}

function contentWords(text: string): string[] {
  return (text.toLowerCase().replace(/’/g, "'").match(CONTENT_WORD) ?? []).filter(
    (w) => w.length >= 4,
  );
}

/** Enough real words, written like prose rather than class names, ids or code. */
function readsLikeWords(text: string): boolean {
  const tokens = text.trim().split(/\s+/);
  const plain = tokens.filter((t) => t.length <= MAX_WORD_CHARS && PLAIN_WORD.test(t));
  const long = plain.filter((t) => t.length >= 4).length;
  return long >= MIN_WORDS && plain.length / tokens.length >= WORDY_SHARE;
}

/** Readable text hidden as base64 inside a value (encoded instructions are a known trick). */
function decodedRuns(value: string): string[] {
  return (value.match(BASE64_RUN) ?? []).flatMap((run) => {
    const text = Buffer.from(run, 'base64').toString('utf8');
    if (!text || text.includes('�')) return [];
    const printable = [...text].filter((c) => PRINTABLE.test(c)).length / [...text].length;
    return printable >= PRINTABLE_SHARE && readsLikeWords(text) ? [text.trim()] : [];
  });
}

/** Every piece of text in the markup, labelled by where it sits. */
function markupSegments(html: string): Segment[] {
  const segments: Segment[] = [];
  const flushOnClose: boolean[] = [];
  let skipDepth = 0;
  let buffer = '';

  const push = (kind: Kind, raw: string) => {
    const text = raw.replace(/\s+/g, ' ').trim();
    if (text) segments.push({ kind, text });
    for (const decoded of kind === 'text' ? [] : decodedRuns(raw))
      segments.push({ kind: 'decoded', text: decoded });
  };
  const flush = () => {
    push('text', buffer);
    buffer = '';
  };

  const parser = new Parser({
    onopentag(name, attributes) {
      if (SKIPPED.has(name)) skipDepth += 1;
      const marked = 'hidden' in attributes || 'aria-hidden' in attributes || 'style' in attributes;
      const separate = BLOCKS.has(name) || marked;
      flushOnClose.push(separate);
      if (separate) flush();
      for (const [attribute, value] of Object.entries(attributes)) {
        if (!value) continue;
        const kind = TEXT_ATTRIBUTES[attribute];
        if (kind) push(kind, value);
        else if (attribute.startsWith('data-')) push('data', value);
        else if (name === 'meta' && attribute === 'content') push('meta', value);
      }
    },
    ontext(text) {
      if (skipDepth === 0) buffer += text;
    },
    onclosetag(name) {
      if (SKIPPED.has(name)) skipDepth = Math.max(0, skipDepth - 1);
      if (flushOnClose.pop()) flush();
    },
    oncomment(text) {
      push('comment', text);
    },
  });
  parser.write(html.slice(0, MARKUP_MAX_CHARS));
  parser.end();
  flush();
  return segments;
}

/**
 * The page's unseen text, one labelled line per piece, or null when there is none. `visible` is
 * what the reader returned; pieces it mostly already contains are left out.
 */
export function hiddenPageText(html: string, visible: string): string | null {
  const shown = new Set(contentWords(visible));
  const lines: string[] = [];
  const kept = new Set<string>();
  for (const segment of markupSegments(html)) {
    const key = segment.text.toLowerCase();
    if (kept.has(key) || !readsLikeWords(segment.text)) continue;
    const words = contentWords(segment.text);
    const shownShare = words.filter((w) => shown.has(w)).length / words.length;
    if (segment.kind !== 'decoded' && shownShare >= SHOWN_SHARE) continue;
    kept.add(key);
    lines.push(`${LABELS[segment.kind]}: ${segment.text}`);
  }
  const text = lines.join('\n');
  if (!text) return null;
  return text.length > HIDDEN_TEXT_MAX_CHARS
    ? `${text.slice(0, HIDDEN_TEXT_MAX_CHARS)} … (cut)`
    : text;
}
