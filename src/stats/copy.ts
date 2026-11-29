// R-D2 (mockups/r-d2-plan.md §C1–§C8): the Stats page's and its card lists' words, and the dates on them. Sentence case;
// numbers through cards()/plural(); local dates with date-fns. Never "interval", "stability", "retention",
// "mastered" or "you missed" ("Missed last time" is D150's flag). No exclamation marks, middle dots or arrows. Pure.
import { format } from 'date-fns';
import { dateOfKey } from '../components/Tiles';
import { cards, plural } from '../lib/copy';
import { LEGEND_LINE } from '../lib/stageCopy';
import type { Stage } from '../lib/stages';
import { RANGES, answersIn, type ByButton, type RangeDays, type RangeStats, type WeekBucket } from '../lib/stats';

/** What a Stats row opens (§C4): the five stages, Set aside, Missed last time and Due now. */
export type ListGroup = Stage | 'setAside' | 'missed' | 'due';

const SLUGS: Record<ListGroup, string> = {
  mature: 'mature',
  young: 'young',
  learning: 'learning',
  relearning: 'relearning',
  new: 'new',
  setAside: 'set-aside',
  missed: 'missed',
  due: 'due',
};

export const slugOf = (g: ListGroup): string => SLUGS[g];

/** The group a list address names, or null (an unknown one goes back to Stats). */
export function groupOfSlug(slug: string | undefined): ListGroup | null {
  for (const [g, s] of Object.entries(SLUGS)) if (s === slug) return g as ListGroup;
  return null;
}

/** `?days=` is 7, 30 or 90; anything else is 7. */
export function daysOf(param: string | null): RangeDays {
  const n = Number(param);
  return (RANGES as readonly number[]).includes(n) ? (n as RangeDays) : 7;
}

export const LIST_TITLE: Record<ListGroup, string> = {
  mature: 'Mature cards',
  young: 'Young cards',
  learning: 'Learning cards',
  relearning: 'Relearning cards',
  new: 'New cards',
  setAside: 'Set-aside cards',
  missed: 'Missed last time',
  due: 'Due now',
};

/** The Stats page's Missed last time row (a group of cards, so always "these"). */
export const MISSED_SUB = 'You chose Again the last time you reviewed these.';

/**
 * The list's meaning line, after "3 cards in AP Bio unit 4." (the stages' are r-d1 §4's legend lines). `n` is the
 * list's length: for one card, Missed says "…you reviewed it." and Set aside "It doesn't come up in reviews."
 * (D197, UI-CRIT-H2 O1).
 */
export function listMeaning(g: ListGroup, n: number): string {
  if (g === 'missed') return n === 1 ? 'You chose Again the last time you reviewed it.' : MISSED_SUB;
  if (g === 'due') return 'In the order Review shows them.';
  if (g === 'setAside') return n === 1 ? "It doesn't come up in reviews." : "They don't come up in reviews.";
  return LEGEND_LINE[g];
}

/** "3 cards in AP Bio unit 4." (a deck name that already ends a sentence gets no second full stop). */
export const listCount = (n: number, deckName: string): string => `${cards(n)} in ${deckName}${/[.!?]$/.test(deckName) ? '' : '.'}`;

// ---------- R-H §5.3 (D193): a list's next step ----------

/** "Practice 9 cards": a Young or Mature list's practice row (its cards that aren't due now). */
export const practiceRowLabel = (n: number): string => `Practice ${cards(n)}`;

/** The practice row's sub-line: what a round doesn't do. */
export const practiceSub = (n: number): string => `Earns no XP and doesn't change when ${n === 1 ? 'it comes' : 'they come'} back.`;

/**
 * "2 of these are due now." / "1 of these is due now." / "All 3 are due now." With `practice` (Young and Mature) and
 * some but not all of the list due, it says the round leaves them out: "…, so practice leaves them out."
 * D196(4) (UI-CRIT-H1 3): a list of one that's due: "It's due now."; both of two: "Both are due now." With every card
 * due there is no practice row, so those never mention it.
 */
export function dueLine(due: number, total: number, practice: boolean): string {
  if (due === total && total === 1) return "It's due now.";
  if (due === total && total === 2) return 'Both are due now.';
  const base = due === total ? `All ${total} are due now` : due === 1 ? '1 of these is due now' : `${due} of these are due now`;
  return `${base}${practice && due < total ? `, so practice leaves ${due === 1 ? 'it' : 'them'} out` : ''}.`;
}

/**
 * Missed, Learning, Relearning and New have no practice round (LS-H1: the first three are due within 90 s of their
 * last answer; New cards start in Review). `n` is the list's length: one card, "It comes back in Review." (D196(4)).
 * Null for the other lists.
 */
export function comeBackLine(g: ListGroup, n: number): string | null {
  if (g === 'new') return 'New cards start in Review.';
  if (g !== 'missed' && g !== 'learning' && g !== 'relearning') return null;
  return n === 1 ? 'It comes back in Review.' : 'These come back in Review.';
}

/** R13, under the table's caption ("this device's": D49, laptops too). */
export const TZ_LINE =
  "Days follow this device's current time zone and start at midnight; weeks start on Monday. If you change time zone, past answers are regrouped in the new one, so one near midnight can move to the day before or after.";

/** §C5: "41 answers from 9 different cards in the last 7 days." / "No answers in the last 7 days." / "No answers yet." */
export function answersSummary(r: RangeStats, days: RangeDays, everAnswered: boolean): string {
  if (r.answers === 0) return everAnswered ? `No answers in the last ${days} days.` : 'No answers yet.';
  const from = r.cards === 1 ? '1 card' : `${r.cards} different cards`;
  return `${plural(r.answers, 'answer')} from ${from} in the last ${days} days.`;
}

/** §C6's heading. */
export const chartTitle = (days: RangeDays): string => (days === 90 ? 'Each week, last 90 days' : `Each day, last ${days} days`);

/** The table's caption. */
export const tableCaption = (days: RangeDays): string => (days === 90 ? 'Answers each week, last 90 days' : `Answers each day, last ${days} days`);

/** "6 answers" / "No answers" (the readout's second line starts with it). */
export const answersWord = (byButton: Readonly<ByButton>): string => {
  const n = answersIn(byButton);
  return n === 0 ? 'No answers' : plural(n, 'answer');
};

// ---------- Dates ----------

const d = dateOfKey;

/** A day's radio name: "Tuesday, November 25", or "Today". */
export const dayName = (key: string, today: string): string => (key === today ? 'Today' : format(d(key), 'EEEE, MMMM d'));

/**
 * D161(1): a date label as the pieces a line may break between, never inside one: "Tue," | "Nov 25",
 * "Aug 31" | "to Sep 6" | "(5 days)", "(so far),". Drawn as white-space:nowrap spans with a space between them
 * (AnswersChart), so the label's text is its pieces joined by spaces, as before.
 */
export type Pieces = readonly string[];

/** A day, "Tue," | "Nov 25": a line may break after the weekday, never inside the date. */
const dayPieces = (key: string): Pieces => [format(d(key), 'EEE,'), format(d(key), 'MMM d')];

/** A day's row in the table: "Tue, Nov 25", or "Today (so far)". */
export const dayRowPieces = (key: string, today: string): Pieces => (key === today ? ['Today', '(so far)'] : dayPieces(key));

/** The 7-day axis: "Sat" … "Today". */
export const weekdayTick = (key: string, today: string): string => (key === today ? 'Today' : format(d(key), 'EEE'));

/** The 30-day axis: "Nov 21" … "Today". */
export const dateTick = (key: string, today: string): string => (key === today ? 'Today' : format(d(key), 'MMM d'));

/** A week's dates: "Nov 17" | "to 23", "Oct 27" | "to Nov 2", "Jan 5". */
const datePieces = (w: WeekBucket): Pieces => {
  const a = d(w.first);
  const b = d(w.last);
  return w.first === w.last ? [format(a, 'MMM d')] : [format(a, 'MMM d'), `to ${format(b, a.getMonth() === b.getMonth() ? 'd' : 'MMM d')}`];
};

/** R12: a week of fewer than 7 counted days says so, "(5 days)"; a full week, nothing. */
const shortWeek = (w: WeekBucket): Pieces => (w.days < 7 ? [`(${plural(w.days, 'day')})`] : []);

/** A past week: its dates, then R12's count of days when it has fewer than 7. */
const rangePieces = (w: WeekBucket): Pieces => [...datePieces(w), ...shortWeek(w)];

/** "Nov 17 to 23", "Oct 27 to Nov 2"; R12: a week of fewer than 7 counted days says so, "Oct 8 to 12 (5 days)". */
export const weekRange = (w: WeekBucket): string => rangePieces(w).join(' ');

/**
 * The readout's first line (D160(6), D161(1)): plain words (`lead`), then a date label's pieces. The pieces are drawn
 * as one inline block, so a label that fits on a line moves to the next line whole, and one wider than the line (200%
 * text on a phone) breaks only between its pieces: "Aug 31" | "to Sep 6", never "Aug 31 to Sep" | "6".
 */
export interface ReadoutLine {
  lead: string;
  pieces: Pieces;
}

/** The readout's first line as one string (what the hidden live line says). */
export const lineText = (l: ReadoutLine): string => l.lead + l.pieces.join(' ');

/** A day's readout line: "Tue, Nov 25", or "Today so far". */
export const dayReadoutLine = (key: string, today: string): ReadoutLine =>
  key === today ? { lead: 'Today so far', pieces: [] } : { lead: '', pieces: dayPieces(key) };

/** A week's readout line: "Nov 17 to 23", "Oct 8 to 12 (5 days)", or "This week so far, Nov 24 to 28" (§C6). */
export const weekReadoutLine = (w: WeekBucket, isLast: boolean): ReadoutLine =>
  isLast ? { lead: 'This week so far, ', pieces: datePieces(w) } : { lead: '', pieces: rangePieces(w) };

/** The readout's first line for a week, as one string. */
export const weekReadout = (w: WeekBucket, isLast: boolean): string => lineText(weekReadoutLine(w, isLast));

/** A week's radio name: "Week of November 17" (its first counted day), or "This week". */
export const weekName = (w: WeekBucket, isLast: boolean): string => (isLast ? 'This week' : `Week of ${format(d(w.first), 'MMMM d')}`);

/** The 90-day axis: "Nov 17" … "This week". */
export const weekTick = (w: WeekBucket, isLast: boolean): string => (isLast ? 'This week' : format(d(w.first), 'MMM d'));

/**
 * A week's row in the table: "Nov 17 to 23", or "This week (so far), Nov 23 to 28" (LS-21B F1: the dates too). D161(1):
 * "(so far)," stays together; "This" and "week" are pieces of their own, so the 90-day table still fits its box on a
 * phone at 100% text and shows its Again column at 200%.
 */
export const weekRowPieces = (w: WeekBucket, isLast: boolean): Pieces => (isLast ? ['This', 'week', '(so far),', ...datePieces(w)] : rangePieces(w));

/** A week's row as one string. */
export const weekRow = (w: WeekBucket, isLast: boolean): string => weekRowPieces(w, isLast).join(' ');
