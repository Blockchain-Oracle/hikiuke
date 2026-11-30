/**
 * The demo film shown on /demo: the YouTube video, its length and the moments to jump to.
 * Chapter times match the chapters in the video's YouTube description.
 */

export interface Chapter {
  /** Seconds from the start of the film. */
  readonly at: number;
  readonly title: string;
}

export interface DemoFilm {
  /** The YouTube video id, e.g. "3AzeYfL6Tqc". */
  readonly videoId: string;
  /** "2:58". */
  readonly length: string;
  readonly chapters: readonly Chapter[];
}

export const DEMO_FILM: DemoFilm = {
  videoId: 'WQNfJjXgOok',
  length: '2:58',
  chapters: [
    { at: 0, title: 'My agent calls me in the middle of my hello' },
    { at: 31, title: 'The problem: agents nobody trusts alone' },
    { at: 45, title: 'Hikiuke: hand it over, walk away' },
    { at: 60, title: 'Hand it a job in one sentence' },
    { at: 72, title: 'A pull request reviewed with nobody at the keyboard' },
    { at: 101, title: 'Receipts, and a Trap Pack attack it ignored' },
    { at: 119, title: 'A real browser you can watch, take over and replay' },
    { at: 138, title: 'Routines and Stop everything' },
    { at: 156, title: 'Call it and share your screen' },
  ],
};

const SECONDS_PER_MINUTE = 60;

/** "1:05" from 65 seconds. */
export function clock(seconds: number): string {
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  const rest = seconds % SECONDS_PER_MINUTE;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

/** The privacy-enhanced YouTube player for the film, starting at `start` seconds. */
export function embedUrl(videoId: string, start: number): string {
  const params = new URLSearchParams({
    autoplay: '1',
    start: String(start),
    rel: '0',
    modestbranding: '1',
  });
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${params}`;
}
