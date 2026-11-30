/**
 * Threads (messenger.md §3–§5): the agent's own thread, one thread per job, one channel per routine.
 * Every run belongs to exactly one thread; the thread list is how people find their work.
 */

export const THREAD_KINDS = ['agent', 'job', 'routine'] as const;
export type ThreadKind = (typeof THREAD_KINDS)[number];

/** What the avatar shows: a real provider logo, or a glyph for work with no provider. */
export const THREAD_AVATARS = [
  'hikiuke',
  'gmail',
  'calendar',
  'drive',
  'slack',
  'github',
  'browser',
  'search',
  'research',
  'call',
  'voice',
  'travel',
  'shopping',
  'job',
] as const;
export type ThreadAvatar = (typeof THREAD_AVATARS)[number];

/** Folder tabs above the thread list, in order. */
export const THREAD_FOLDERS = ['all', 'needs_you', 'working', 'routines', 'done'] as const;
export type ThreadFolder = (typeof THREAD_FOLDERS)[number];

export const THREAD_FOLDER_LABEL: Record<ThreadFolder, string> = {
  all: 'All',
  needs_you: 'Needs you',
  working: 'Working',
  routines: 'Routines',
  done: 'Done',
};

export const AGENT_THREAD_TITLE = 'Hikiuke';

/** A thread title is the job in a few words; longer requests are cut at a word boundary. */
export const THREAD_TITLE_MAX_CHARS = 60;

export function threadTitleFrom(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= THREAD_TITLE_MAX_CHARS) return clean;
  const cut = clean.slice(0, THREAD_TITLE_MAX_CHARS);
  const lastSpace = cut.lastIndexOf(' ');
  return `${cut.slice(0, lastSpace > THREAD_TITLE_MAX_CHARS / 2 ? lastSpace : cut.length)}…`;
}

/** Picks an avatar from the words of a request or trigger, so the list reads at a glance. */
export function threadAvatarFor(text: string, source?: string): ThreadAvatar {
  const t = text.toLowerCase();
  if (source === 'voice') return 'voice';
  if (/\bpull request|\bpr #|github|\bcommit|\bbuild failed|workflow/.test(t)) return 'github';
  if (/^email from|\bgmail|\breply\b|\binbox/.test(t)) return 'gmail';
  if (/calendar|meeting|\bschedule|\bevent\b/.test(t)) return 'calendar';
  if (/\bdrive\b|\bdoc\b|\bfolder/.test(t)) return 'drive';
  if (/slack/.test(t)) return 'slack';
  // A link or a site means the browser, even when the job mentions a phone number.
  if (/website|\bsite\b|\bpage\b|browse|\bform\b|https?:\/\//.test(t)) return 'browser';
  if (/\b(call|ring) (a|the|them|him|her|my)\b|\bphone call\b/.test(t)) return 'call';
  if (/flight|fare|hotel|trip|travel/.test(t)) return 'travel';
  if (/\bbuy\b|\bcart\b|price|shop|cheaper|deal/.test(t)) return 'shopping';
  if (/paper|arxiv|research|study|literature|cite/.test(t)) return 'research';
  if (/search|look up|find\b/.test(t)) return 'search';
  return 'job';
}

/** Where a follow-up's request moves from the earlier context to what the owner says now. */
export const FOLLOW_UP_MARKER = 'Now the owner says: ';

/** The owner's own words for a run (a follow-up's request carries earlier context first). */
export function ownerWords(request: string): string {
  const at = request.lastIndexOf(FOLLOW_UP_MARKER);
  return at >= 0 ? request.slice(at + FOLLOW_UP_MARKER.length) : request;
}
