// R-D1 (D148, D149; mockups/r-d1-plan.md §1): a deck's full history and its numbers. R-D1 shows the stage counts on
// the deck rows (through stageCounts, the same counting); R-D2's Stats page builds on deckStats. Read-only.
// R-D2 (D158; mockups/r-d2-plan.md §B, LS-21A R1–R15): the card is the unit (a Reverse note is 2 cards, a Cloze note
// one per blank); deckStats returns each group's id list and every count is that list's length, so a number on the
// Stats page always equals the list it opens. 90-day weeks start on Monday, from day keys. Percentages per R14.
// Budget (D158 U2, R-D1's revised one): the page's whole derivation within 10% of the raw getAll in desktop Chrome,
// at most 1 s at 4× CPU throttle (tools/stats-bench.mjs measures it).
import { Rating } from 'ts-fsrs';
import type { Card, NigiriDb, Note, Review } from './db';
import { inDeckOrder } from './notes';
import { weekdayMon0 } from './progress';
import { isNewCard, type Grade } from './scheduler';
import { STAGE_ORDER, latestOf, stageOf, type Stage, type StageCounts } from './stages';
import { addDaysToKey, localDayKey, startOfLocalDayOffset } from './time';

/** A review cut to what the numbers need (D148). */
export type HistoryReview = Pick<Review, 'cardId' | 'reviewTime' | 'rating' | 'lastReviewAt'>;

export interface DeckHistory {
  cards: Card[];
  notes: Note[];
  reviews: HistoryReview[];
}

/**
 * The deck's cards, notes and every review (reviews.where('deckId'), the full history), in one read transaction,
 * so a deck being deleted is seen whole or gone. Each review is cut to {cardId, reviewTime, rating, lastReviewAt}.
 */
export async function readDeckHistory(db: NigiriDb, deckId: string): Promise<DeckHistory> {
  return db.transaction('r', [db.cards, db.notes, db.reviews], async () => {
    const [cards, notes, reviews] = await Promise.all([
      db.cards.where('deckId').equals(deckId).toArray(),
      db.notes.where('deckId').equals(deckId).toArray(),
      db.reviews.where('deckId').equals(deckId).toArray(),
    ]);
    return {
      cards,
      notes,
      reviews: reviews.map((r) => ({ cardId: r.cardId, reviewTime: r.reviewTime, rating: r.rating, lastReviewAt: r.lastReviewAt })),
    };
  });
}

/** The answer counts by button: index 0 is Again (1) … 3 is Easy (4). */
export type ByButton = [number, number, number, number];

export const DAYS_KEPT = 90;
export const RANGES = [7, 30, 90] as const;
export type RangeDays = (typeof RANGES)[number];

export interface RangeStats {
  /** Every answer in the range (four grades on one card are four answers, A13). */
  answers: number;
  byButton: ByButton;
  /** Different cards answered in the range. */
  cards: number;
}

export interface DayBucket {
  /** The local calendar day, 'YYYY-MM-DD' (D58). */
  key: string;
  byButton: ByButton;
}

/**
 * R-D2 R2: the groups a Stats count opens. The five stages and Set aside partition the deck (R3: each card once);
 * Missed and Studied are subsets of the stages, never slices.
 */
export type StatsGroup = Stage | 'setAside' | 'missed' | 'studied';

export interface DeckStats {
  /** Every card in the deck, set aside or not. */
  total: number;
  /** D148: the denominator, cards not set aside. */
  active: number;
  /** lists.setAside.length. */
  setAside: number;
  /** Over cards not set aside: each is lists[stage].length. */
  stages: StageCounts;
  /** Each stage's share of `active` (0 to 1); null when no card is active ("no percentages"). */
  shares: Record<Stage, number> | null;
  /** lists.missed.length: cards not set aside, not New, whose latest review is Again (R4). */
  missed: number;
  /** lists.studied.length: cards not set aside and not New (R5's N). */
  studied: number;
  /**
   * R2: each group's card ids. With `notes` given, in the deck page's order (notes newest first; a reverse card after
   * its forward card; blanks in number order), except Missed: most recent Again first.
   */
  lists: Record<StatsGroup, string[]>;
  /** The last 90 local days, oldest first; today is the last. 7 and 30 are its last 7 and 30. */
  days: DayBucket[];
  ranges: Record<RangeDays, RangeStats>;
  /** Every answer over the full history (R7), so the page can tell "No answers yet." from an empty range. */
  everAnswered: number;
}

const emptyButtons = (): ByButton => [0, 0, 0, 0];

/**
 * One pass over the reviews (D148), then one over the cards. A review whose card isn't in `cards` (a deleted note's)
 * counts nowhere. Days are local calendar days, cut at each local midnight (startOfLocalDayOffset), so a
 * daylight-saving day is 23 or 25 hours. Missed uses latestOf's tie rule without a replay (the cut reviews can't
 * replay): a tie it can't settle is no flag. R8: set-aside cards' answers count in every answer number. `notes` (the
 * deck's) only orders the lists. Pure: `now` is passed in.
 */
export function deckStats(cards: readonly Card[], reviews: readonly HistoryReview[], now: Date, notes?: readonly Note[]): DeckStats {
  const byId = new Map<string, Card>();
  for (const c of cards) byId.set(c.id, c);

  // Day boundaries: starts[i] is the start of day i (0 = 89 days ago), starts[90] the start of tomorrow.
  const starts: number[] = [];
  for (let i = 0; i <= DAYS_KEPT; i++) starts.push(startOfLocalDayOffset(now, i - (DAYS_KEPT - 1)).getTime());
  const first = starts[0];
  const end = starts[DAYS_KEPT];
  const days: DayBucket[] = [];
  for (let i = 0; i < DAYS_KEPT; i++) days.push({ key: localDayKey(new Date(starts[i])), byButton: emptyButtons() });

  const ranges = {} as Record<RangeDays, RangeStats>;
  const seen = {} as Record<RangeDays, Set<string>>;
  for (const n of RANGES) {
    ranges[n] = { answers: 0, byButton: emptyButtons(), cards: 0 };
    seen[n] = new Set();
  }

  // Each card's reviews at its latest time (for Missed), kept as the pass goes.
  const latestTime = new Map<string, number>();
  const latestTied = new Map<string, HistoryReview[]>();

  let everAnswered = 0;
  for (const r of reviews) {
    if (!byId.has(r.cardId)) continue;
    if (r.rating >= 1 && r.rating <= 4) everAnswered += 1;
    const t = r.reviewTime.getTime();
    const lt = latestTime.get(r.cardId);
    if (lt === undefined || t > lt) {
      latestTime.set(r.cardId, t);
      latestTied.set(r.cardId, [r]);
    } else if (t === lt) {
      latestTied.get(r.cardId)!.push(r);
    }
    if (t < first || t >= end) continue;
    // The day: the last start at or before t.
    let lo = 0;
    let hi = DAYS_KEPT - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= t) lo = mid;
      else hi = mid - 1;
    }
    const b = (r.rating as Grade) - 1;
    if (b < 0 || b > 3) continue;
    days[lo].byButton[b] += 1;
    const age = DAYS_KEPT - 1 - lo; // 0 = today
    for (const n of RANGES) {
      if (age >= n) continue;
      ranges[n].answers += 1;
      ranges[n].byButton[b] += 1;
      seen[n].add(r.cardId);
    }
  }
  for (const n of RANGES) ranges[n].cards = seen[n].size;

  const lists: Record<StatsGroup, string[]> = { mature: [], young: [], learning: [], relearning: [], new: [], setAside: [], missed: [], studied: [] };
  const missedAt = new Map<string, number>();
  for (const c of notes ? inDeckOrder(notes, cards) : cards) {
    if (c.suspendedAt != null) {
      lists.setAside.push(c.id);
      continue;
    }
    lists[stageOf(c)].push(c.id);
    if (isNewCard(c)) continue;
    lists.studied.push(c.id);
    const tied = latestTied.get(c.id);
    if (!tied) continue;
    const latest = latestOf(tied);
    if (latest.kind === 'one' && latest.review.rating === Rating.Again) {
      lists.missed.push(c.id);
      missedAt.set(c.id, latest.review.reviewTime.getTime());
    }
  }
  // §C4: Missed, most recent Again first (a stable sort keeps the deck order for equal times).
  lists.missed.sort((a, b) => missedAt.get(b)! - missedAt.get(a)!);
  const stages: StageCounts = {
    mature: lists.mature.length,
    young: lists.young.length,
    learning: lists.learning.length,
    relearning: lists.relearning.length,
    new: lists.new.length,
  };
  const setAside = lists.setAside.length;
  const active = cards.length - setAside;
  let shares: Record<Stage, number> | null = null;
  if (active > 0) {
    shares = { ...stages };
    for (const st of STAGE_ORDER) shares[st] = stages[st] / active;
  }
  return { total: cards.length, active, setAside, stages, shares, missed: lists.missed.length, studied: lists.studied.length, lists, days, ranges, everAnswered };
}

// ---------- R-D2: weeks and percentages ----------

/** R12: one of the 90 days' Monday weeks. The first may start mid-week; the last runs Monday to today. */
export interface WeekBucket {
  /** The first and last counted day keys. */
  first: string;
  last: string;
  /** Counted days (1 to 7). */
  days: number;
  byButton: ByButton;
}

/**
 * R12: the 90 days grouped by Monday with day-key arithmetic (weekdayMon0, addDaysToKey), never ms ÷ 7 days: 13
 * buckets when today is a Saturday or Sunday, else 14. Every day is in exactly one bucket, so the buckets sum to
 * ranges[90]. Pure, O(days).
 */
export function weeksOf(days: readonly DayBucket[]): WeekBucket[] {
  const out: WeekBucket[] = [];
  let monday: string | null = null;
  for (const d of days) {
    const m = addDaysToKey(d.key, -weekdayMon0(d.key));
    if (m !== monday) {
      monday = m;
      out.push({ first: d.key, last: d.key, days: 0, byButton: emptyButtons() });
    }
    const w = out[out.length - 1];
    w.last = d.key;
    w.days += 1;
    for (let b = 0; b < 4; b++) w.byButton[b] += d.byButton[b];
  }
  return out;
}

/** The answers in a day or week (its four buttons added up). */
export const answersIn = (byButton: Readonly<ByButton>): number => byButton[0] + byButton[1] + byButton[2] + byButton[3];

/**
 * R14: a stage's share of the cards not set aside, as a whole number: none when no card is active; "<1%" for a
 * non-zero share under 0.5%; ">99%" when it rounds to 100 while another stage has cards. Rounds half up, exactly
 * (integers only). Not forced to sum to 100.
 */
export function shareText(count: number, active: number): string | null {
  if (active <= 0) return null;
  if (count <= 0) return '0%';
  if (count * 200 < active) return '<1%';
  const pct = Math.floor((count * 200 + active) / (2 * active));
  if (pct >= 100 && count < active) return '>99%';
  return `${pct}%`;
}

/** R-D2: everything the Stats page shows from one read (R15): the deck's numbers and its 90-day weeks. Pure. */
export interface StatsView {
  stats: DeckStats;
  weeks: WeekBucket[];
}

export function statsView(history: DeckHistory, now: Date): StatsView {
  const stats = deckStats(history.cards, history.reviews, now, history.notes);
  return { stats, weeks: weeksOf(stats.days) };
}
