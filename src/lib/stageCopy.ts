// R-D1 (D149, D150; mockups/r-d1-plan.md §4): the info sheet's words. No scheduler words ("interval", "stability")
// and never "mastered". Pure: every function takes `now`.
import { format } from 'date-fns';
import { NBSP } from './copy';
import type { Card } from './db';
import { formatReturn, type SchedFields } from './scheduler';
import { stageOf, type Stage } from './stages';
import { calendarDaysBetween } from './time';

/** The stage line under the sheet's title (17px ink). */
export const STAGE_LINE: Record<Stage, string> = {
  new: "You haven't studied this card yet. Its label changes after your first answer.",
  learning: "You've just started this card. It comes back soon, until you remember it.",
  young: 'You remembered this card last time. Its next gap is under 21 days.',
  mature: 'You remembered this card last time. Its next gap is 21 days or more, and it still comes back.',
  relearning: 'You knew this card, then missed it. It comes back soon, then at longer gaps again.',
};

/** The Missed block's line, in ink under the red flag. */
export const MISSED_LINE = 'You chose Again the last time you reviewed this card.';

/** "What the labels mean": one line per stage, in the bar's order (STAGE_ORDER). */
export const LEGEND_LINE: Record<Stage, string> = {
  mature: 'Remembered. Next gap 21 days or more.',
  young: 'Remembered. Next gap under 21 days.',
  learning: 'Just started. Comes back soon.',
  relearning: 'Missed after you knew it. Comes back soon.',
  new: 'Not studied yet.',
};

export const LEGEND_TOGGLE = 'What the labels mean';
export const LEGEND_MISSED = "Missed last time shows when you chose Again on a card's last review.";
export const THIS_CARD = 'This card';

const shortTerm = (stage: Stage) => stage === 'learning' || stage === 'relearning';
const time = (d: Date) => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(d);
/** "Today", or "Nov 20" ("Nov 20, 2025" in another year). */
function day(d: Date, now: Date): string {
  if (calendarDaysBetween(now, d) === 0) return 'Today';
  return format(d, d.getFullYear() === now.getFullYear() ? 'MMM d' : 'MMM d, yyyy');
}

type InfoCard = Pick<SchedFields, 'state' | 'scheduledDays' | 'dueAt' | 'lastReviewAt'> & Pick<Card, 'suspendedAt'>;

/**
 * Last review (D149): "Not studied yet" for New; the date for Young and Mature ("Nov 20"); the date and time for
 * Learning and Relearning ("Today, 4:11 PM").
 */
export function lastReviewText(card: InfoCard, now: Date): string {
  const stage = stageOf(card);
  if (stage === 'new' || !card.lastReviewAt) return 'Not studied yet';
  const at = card.lastReviewAt;
  return shortTerm(stage) ? `${day(at, now)}, ${time(at)}` : day(at, now);
}

/**
 * Gap set last time (D149): "about 12 days" (⌊scheduledDays⌋, so the sheet agrees with the badge at 20.6 days;
 * "about 1 day") for Young and Mature; formatReturn(dueAt − lastReviewAt) ("1 min") for Learning and Relearning;
 * null (the row is hidden) for New.
 */
export function gapText(card: InfoCard): string | null {
  const stage = stageOf(card);
  if (stage === 'new' || !card.lastReviewAt) return null;
  if (shortTerm(stage)) return formatReturn(card.dueAt.getTime() - card.lastReviewAt.getTime());
  const days = Math.max(1, Math.floor(card.scheduledDays));
  return `about ${days}${NBSP}${days === 1 ? 'day' : 'days'}`;
}

/**
 * Next review (D149): "Set aside", "Due now" once due, else the date ("Dec 3"), with the time for Learning and
 * Relearning ("Today, 4:12 PM"). The plan's "Tomorrow" for a resting card (D141) isn't here: the sheet opens only on
 * the card Review shows, and a resting card is never shown (CR-19L O2).
 */
export function nextReviewText(card: InfoCard, now: Date): string {
  if (card.suspendedAt != null) return 'Set aside';
  if (card.dueAt.getTime() <= now.getTime()) return 'Due now';
  return shortTerm(stageOf(card)) ? `${day(card.dueAt, now)}, ${time(card.dueAt)}` : day(card.dueAt, now);
}
