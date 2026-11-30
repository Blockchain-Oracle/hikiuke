/**
 * Photos and files the owner attaches to a message ("show it the paper"). The job's request
 * carries them as a short list the agent reads with read_upload; every surface splits that list
 * back out, so a bubble shows the owner's words and the files, never the keys.
 */

import { ownerWords } from './threads.ts';

export interface Attachment {
  key: string;
  name: string;
  type: string;
}

export const ATTACHMENTS_MAX = 5;

/** Files the owner hands over live under the owner, so only their own runs can read them. */
export function uploadPrefix(userId: string): string {
  return `uploads/${userId}/`;
}

/** What a message says when the owner sends only files. */
export const ATTACHMENTS_ONLY_TEXT = 'Read this and handle what it needs.';

const HEADER = 'The owner attached:';
const LINE = /^- (.+) \(([^()]+)\): read_upload with key "([^"]+)"$/;

export function isPhoto(type: string): boolean {
  return type === 'image/jpeg' || type === 'image/png' || type === 'image/webp';
}

/** The owner's words with the attachments listed after them, the way the job reads them. */
export function withAttachments(text: string, attachments: readonly Attachment[]): string {
  if (attachments.length === 0) return text;
  const list = attachments.map((a) => `- ${a.name} (${a.type}): read_upload with key "${a.key}"`);
  return [text, '', HEADER, ...list].join('\n');
}

/** The reverse of withAttachments: the owner's words, and the files they attached. */
export function splitAttachments(request: string): { text: string; attachments: Attachment[] } {
  const at = request.lastIndexOf(`\n\n${HEADER}\n`);
  if (at < 0) return { text: request, attachments: [] };
  const attachments: Attachment[] = [];
  for (const line of request.slice(at + HEADER.length + 3).split('\n')) {
    const match = LINE.exec(line);
    if (match?.[1] && match[2] && match[3]) {
      attachments.push({ name: match[1], type: match[2], key: match[3] });
    }
  }
  return { text: request.slice(0, at), attachments };
}

/** What the owner said for a run, and the files they sent with it. */
export function ownerMessage(request: string): { text: string; attachments: Attachment[] } {
  return splitAttachments(ownerWords(request));
}
