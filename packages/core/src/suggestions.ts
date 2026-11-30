/**
 * Cards the agent can suggest after noticing something (notice-and-suggest.md, PLAN M7). The
 * model chooses which card fits and fills it in; each type has one renderer and one executor in
 * code, and a tap is the owner's approval of exactly the stored values.
 */

/** Local wall-clock time "YYYY-MM-DDTHH:MM" in a named IANA time zone. */
export interface ZonedTime {
  readonly local: string;
  readonly timeZone: string;
}

interface CardBase {
  /** One line on why it helps, shown above the card's values. */
  readonly why: string;
}

/** A meeting, a flight, a stay, an appointment, a deadline: something with a time to block. */
export interface CalendarCard extends CardBase {
  readonly kind: 'calendar_event';
  readonly title: string;
  readonly start: ZonedTime;
  /** Can be in another zone than the start (a flight). */
  readonly end: ZonedTime;
  readonly location: string | null;
  /** Set by code after checking the calendar: an event that overlaps, by title. */
  readonly overlaps?: string | null;
}

/** Something to be nudged about at a time: check-in opens, a trial ends, a bill is due. */
export interface ReminderCard extends CardBase {
  readonly kind: 'reminder';
  readonly text: string;
  readonly at: ZonedTime;
}

/** A job Hikiuke could do about it: follow up a refund, compare a renewal, prepare a meeting. */
export interface JobCard extends CardBase {
  readonly kind: 'job';
  readonly title: string;
  readonly request: string;
  /** Run then instead of now (a refund due by the 9th is followed up on the 10th). */
  readonly startAt: ZonedTime | null;
}

export type SuggestionCard = CalendarCard | ReminderCard | JobCard;
export type SuggestionKind = SuggestionCard['kind'];

/** What happened to a card. */
export type CardOutcome =
  | { readonly state: 'open' }
  | { readonly state: 'dismissed' }
  | { readonly state: 'added'; readonly link: string | null }
  | { readonly state: 'scheduled'; readonly at: string }
  | { readonly state: 'started'; readonly threadId: string | null }
  | { readonly state: 'planned'; readonly at: string }
  | { readonly state: 'failed'; readonly reason: string };

/** A card as stored on its note: the values plus what became of them. */
export type StoredCard = SuggestionCard & { readonly outcome: CardOutcome };

/** Where a set of cards came from, shown under them. */
export interface CardSource {
  readonly subject: string;
  readonly from: string | null;
  readonly mailItemId: string;
}

/** At most this many cards from one email: a suggestion, not a to-do list. */
export const MAX_CARDS_PER_EMAIL = 2;
