// Streaks, the study calendar and the totals (D66, D67). Everything is counted from saved reviews and
// cards: nothing new is stored, so Restore and Export carry it all. Days are the phone's local calendar
// days (D58). Pure: every function takes `now`; none reads the clock.
import { NBSP, plural } from './copy';
import type { Card, Review } from './db';
import { addDaysToKey, daysBetweenKeys, localDayKey, parseDayKey } from './time';

export type ReviewLite = Pick<Review, 'cardId' | 'reviewTime'>;

/** Different cards reviewed on each local day that has at least one saved review. */
export function cardsPerDay(reviews: readonly ReviewLite[]): Map<string, number> {
  const sets = new Map<string, Set<string>>();
  for (const r of reviews) {
    const key = localDayKey(r.reviewTime);
    let set = sets.get(key);
    if (!set) sets.set(key, (set = new Set()));
    set.add(r.cardId);
  }
  return new Map([...sets].map(([k, s]) => [k, s.size]));
}

export interface Streak {
  current: number;
  best: number;
}

/**
 * D67: consecutive local days with at least one saved review. The current streak counts today if you
 * reviewed today, otherwise it runs through yesterday (so it isn't 0 in the morning); 0 otherwise.
 * Best is the longest run ever.
 */
export function streakOf(days: ReadonlySet<string> | ReadonlyMap<string, unknown>, now: Date): Streak {
  const has = (k: string) => days.has(k);
  const today = localDayKey(now);
  let current = 0;
  let cursor = has(today) ? today : addDaysToKey(today, -1);
  while (has(cursor)) {
    current += 1;
    cursor = addDaysToKey(cursor, -1);
  }
  const keys = [...days.keys()].filter((k): k is string => typeof k === 'string' && parseDayKey(k) !== null).sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const k of keys) {
    run = prev !== null && daysBetweenKeys(prev, k) === 1 ? run + 1 : 1;
    if (run > best) best = run;
    prev = k;
  }
  return { current, best: Math.max(best, current) };
}

export interface CalendarCell {
  key: string;
  /** Day of the month. */
  date: number;
  /** Month index 0–11. */
  month: number;
  count: number;
  isToday: boolean;
  isFuture: boolean;
}

/** Monday = 0 … Sunday = 6, for a local day key (R-D2's 90-day weeks use it too). */
export function weekdayMon0(key: string): number {
  const p = parseDayKey(key)!;
  return (new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay() + 6) % 7;
}

/**
 * The last `weeks` weeks, each an array of 7 days, Monday first (settlement 2), the last one holding
 * today. The You tile draws each week as a row; Progress's heatmap draws each as a column.
 * Days after today are marked future (drawn blank).
 */
export function calendarWeeks(perDay: ReadonlyMap<string, number>, now: Date, weeks: number): CalendarCell[][] {
  const today = localDayKey(now);
  const lastMonday = addDaysToKey(today, -weekdayMon0(today));
  const first = addDaysToKey(lastMonday, -7 * (weeks - 1));
  const rows: CalendarCell[][] = [];
  for (let w = 0; w < weeks; w++) {
    const row: CalendarCell[] = [];
    for (let d = 0; d < 7; d++) {
      const key = addDaysToKey(first, w * 7 + d);
      const p = parseDayKey(key)!;
      const isFuture = key > today;
      row.push({ key, date: p.d, month: p.m - 1, count: isFuture ? 0 : (perDay.get(key) ?? 0), isToday: key === today, isFuture });
    }
    rows.push(row);
  }
  return rows;
}

/**
 * Progress's heatmap: how many whole week columns fit `width` px of grid, with `cell` px squares and
 * `gap` px between them, kept between `min` and `max` (8 to 52 by default).
 */
export function weeksThatFit(width: number, cell: number, gap: number, min = 8, max = 52): number {
  if (!(width > 0)) return min;
  return Math.max(min, Math.min(max, Math.floor((width + gap) / (cell + gap))));
}

/**
 * The heatmap's month names: one over each week column that holds the 1st of a month, plus the first
 * column when the next name is at least 3 columns away, so the left edge is never unnamed. A name
 * closer than 3 columns to the one before it is dropped, so names never overlap.
 */
export function monthColumns(weeks: readonly CalendarCell[][]): { col: number; month: number }[] {
  const out: { col: number; month: number }[] = [];
  weeks.forEach((col, i) => {
    const first = col.find((c) => c.date === 1 && !c.isFuture);
    if (first && (out.length === 0 || i - out[out.length - 1].col >= 3)) out.push({ col: i, month: first.month });
  });
  if (weeks.length > 0 && (out.length === 0 || out[0].col >= 3)) out.unshift({ col: 0, month: weeks[0][0].month });
  return out;
}

/** The last `n` local days ending today, oldest first, with different cards reviewed on each. */
export function lastDays(perDay: ReadonlyMap<string, number>, now: Date, n: number): { key: string; count: number; isToday: boolean }[] {
  const today = localDayKey(now);
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const key = addDaysToKey(today, -i);
    out.push({ key, count: perDay.get(key) ?? 0, isToday: i === 0 });
  }
  return out;
}

const WEEKDAY_INITIALS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/**
 * Done's strip (pass 2 R2): the last 7 local days ending today, oldest first, each with its own weekday
 * initial, so a streak across Sunday shows on Monday too.
 */
export function stripDays(perDay: ReadonlyMap<string, number>, now: Date): { key: string; letter: string; count: number; isToday: boolean }[] {
  return lastDays(perDay, now, 7).map((d) => ({ ...d, letter: WEEKDAY_INITIALS[weekdayMon0(d.key)] }));
}

/** How many of the last `n` local days (today included) had a review. */
export function daysStudiedIn(perDay: ReadonlyMap<string, number>, now: Date, n: number): number {
  return lastDays(perDay, now, n).filter((d) => d.count > 0).length;
}

/**
 * The first day studied, up to today (a day after today, from a clock set back, doesn't count): the day calendarLine
 * counts from. Null: none yet. (D197: the days before it are drawn as ordinary empty days, as a contribution graph.)
 */
export function firstStudiedDay(perDay: ReadonlyMap<string, number>, now: Date): string | null {
  const today = localDayKey(now);
  let first: string | null = null;
  for (const [key, n] of perDay) if (n > 0 && key <= today && (first === null || key < first)) first = key;
  return first;
}

/**
 * R-H §5.4 (D194, LS-H1 Q4): the line under Days studied. Days count only from the first day studied (days before it
 * aren't absence, E4), up to the `shown` days the grid shows (today last): "Studied on 40 of the last 56 days.", the
 * same on a phone and a laptop once both grids reach back to that first day. Under 7 days since the first: "Studied on
 * 3 days so far." Null when no day inside the grid was studied (the grid's empty line shows instead).
 */
export function calendarLine(perDay: ReadonlyMap<string, number>, now: Date, shown: number): string | null {
  const today = localDayKey(now);
  const first = firstStudiedDay(perDay, now);
  if (first === null) return null;
  const since = daysBetweenKeys(first, today);
  if (since < 7) return `Studied on ${plural(daysStudiedIn(perDay, now, since + 1), 'day')} so far.`;
  const span = Math.min(shown, since + 1);
  const studied = daysStudiedIn(perDay, now, span);
  return studied > 0 ? `Studied on ${studied} of the last ${span}${NBSP}days.` : null;
}

/** The study calendar's colour step for a day (plan §6): 0 none, 1 for 1–9, 2 for 10–29, 3 for 30+. */
export function heatStep(count: number): 0 | 1 | 2 | 3 {
  if (count <= 0) return 0;
  if (count < 10) return 1;
  if (count < 30) return 2;
  return 3;
}

export interface Totals {
  daysStudied: number;
  /** The calendar's numbers added up: different cards reviewed each day, summed over every day. */
  cardsReviewed: number;
  cardsMade: number;
}

export function totalsOf(perDay: ReadonlyMap<string, number>, cards: readonly Pick<Card, 'id'>[]): Totals {
  let cardsReviewed = 0;
  for (const n of perDay.values()) cardsReviewed += n;
  return { daysStudied: perDay.size, cardsReviewed, cardsMade: cards.length };
}
