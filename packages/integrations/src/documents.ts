/**
 * Files to text: what an attachment or document says, so the agent can read it. Plain text,
 * calendar invites, CSV, Markdown, JSON and HTML are read directly; PDFs page by page. Anything
 * else is reported as unreadable instead of guessed at.
 */

import { extractText } from 'unpdf';
import { toPlainText } from './gmail.ts';

const MAX_DOWNLOAD_BYTES = 10 * 1024 * 1024;
const MAX_TEXT_CHARS = 30_000;
const DOWNLOAD_TIMEOUT_MS = 20_000;

const TEXT_TYPES = [
  'text/',
  'application/json',
  'application/ics',
  'application/csv',
  'application/xml',
];
const TEXT_EXTENSIONS = [
  '.txt',
  '.md',
  '.csv',
  '.tsv',
  '.ics',
  '.json',
  '.xml',
  '.html',
  '.htm',
  '.eml',
  '.log',
];

export interface DocumentText {
  readonly text: string | null;
  /** Why it couldn't be read, or what to know about how it was read. */
  readonly note: string | null;
  readonly pages: number | null;
}

function isTextual(mimeType: string, filename: string): boolean {
  const lower = filename.toLowerCase();
  return (
    TEXT_TYPES.some((t) => mimeType.startsWith(t)) || TEXT_EXTENSIONS.some((e) => lower.endsWith(e))
  );
}

/**
 * UTF-8 when the bytes are valid UTF-8; otherwise Windows-1252, the usual culprit when a file
 * claims UTF-8 but was saved by an older tool. The note says which, so nothing is silently mangled.
 */
function decodeText(bytes: Uint8Array): { text: string; note: string | null } {
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), note: null };
  } catch {
    return {
      text: new TextDecoder('windows-1252').decode(bytes),
      note: 'This file is not valid UTF-8; it was read as Windows-1252.',
    };
  }
}

export async function fileToText(
  bytes: Uint8Array,
  mimeType: string,
  filename: string,
): Promise<DocumentText> {
  if (mimeType === 'application/pdf' || filename.toLowerCase().endsWith('.pdf')) {
    const { text, totalPages } = await extractText(new Uint8Array(bytes), { mergePages: false });
    const joined = text.map((page, i) => `[page ${i + 1}]\n${page.trim()}`).join('\n\n');
    return { text: joined.slice(0, MAX_TEXT_CHARS), note: null, pages: totalPages };
  }
  if (isTextual(mimeType, filename)) {
    const decoded = decodeText(bytes);
    const isHtml = mimeType.includes('html') || /\.html?$/i.test(filename);
    const text = isHtml ? toPlainText(decoded.text) : decoded.text;
    return { text: text.slice(0, MAX_TEXT_CHARS), note: decoded.note, pages: null };
  }
  return { text: null, note: `I can't read ${mimeType || 'this kind of'} files yet.`, pages: null };
}

/** Downloads a short-lived signed file link with a size cap and a timeout. */
export async function downloadFile(url: string): Promise<Uint8Array> {
  const response = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`Download failed (${response.status})`);
  const length = Number(response.headers.get('content-length') ?? 0);
  if (length > MAX_DOWNLOAD_BYTES) throw new Error('The file is larger than 10 MB.');
  const buffer = new Uint8Array(await response.arrayBuffer());
  if (buffer.byteLength > MAX_DOWNLOAD_BYTES) throw new Error('The file is larger than 10 MB.');
  return buffer;
}
