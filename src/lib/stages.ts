// R-D1 (D148, D149, D150; mockups/r-d1-plan.md §1): each card's stage and "Missed last time". Read-only: nothing
// here writes a card, a review or a scheduling field, and nothing reads the clock.
// Stage, from the stored copy: New, Learning and Relearning are ts-fsrs's own `state`; a Review card is Mature when
// the gap ts-fsrs set at its last review (`scheduledDays`, written only by a review, never by time passing) is
// 21 days or more, else Young. Overdue, resting (D141) and set-aside cards keep their stage. Replaces D74's Solid.
// Missed last time: the card isn't New and its latest stored review is Again. "Latest" never trusts review ids.
import { Rating } from 'ts-fsrs';
import { NBSP } from './copy';
import type { Card, NigiriDb, Review } from './db';
import { SCHED_KEYS, State, isNewCard, reviewCard, type Grade, type SchedFields, type Scheduler } from './scheduler';

export type Stage = 'new' | 'learning' | 'young' | 'mature' | 'relearning';

/** D150: the bar's order, left to right, and the legend's and ledger's, top to bottom. */
export const STAGE_ORDER: readonly Stage[] = ['mature', 'young', 'learning', 'relearning', 'new'];

/** The stage's word on screen (the pill, the sheet's title, the legend). */
export const STAGE_WORD: Record<Stage, string> = {
  mature: 'Mature',
  young: 'Young',
  learning: 'Learning',
  relearning: 'Relearning',
  new: 'New',
};

/** D130: a Review card is Mature from a 21-day gap. */
export const MATURE_DAYS = 21;

export function stageOf(card: Pick<SchedFields, 'state' | 'scheduledDays'>): Stage {
  switch (card.state) {
    case State.New:
      return 'new';
    case State.Learning:
      return 'learning';
    case State.Relearning:
      return 'relearning';
    default:
      // State.Review. A hand-edited Review card below 1 day still reads as Young.
      return card.scheduledDays >= MATURE_DAYS ? 'mature' : 'young';
  }
}

/** The five stage counts, in no particular order (STAGE_ORDER draws them). */
export type StageCounts = Record<Stage, number>;

export const noStages = (): StageCounts => ({ mature: 0, young: 0, learning: 0, relearning: 0, new: 0 });

/**
 * The deck bar's counts (D148, D150): every card not set aside (D133). Set-aside cards are counted apart (the deck
 * cover says "1 set aside"), so the five counts plus the set-aside count are the deck's card count.
 */
export function stageCounts(cards: readonly (Pick<Card, 'state' | 'scheduledDays' | 'suspendedAt'>)[]): StageCounts {
  const out = noStages();
  for (const c of cards) if (c.suspendedAt == null) out[stageOf(c)] += 1;
  return out;
}

export const stageTotal = (c: StageCounts): number => c.mature + c.young + c.learning + c.relearning + c.new;

/** "3 mature, 3 young, 2 learning, 1 relearning, 3 new", in the bar's order, zero parts left out. Never "solid". */
export function stageLine(c: StageCounts): string {
  return STAGE_ORDER.filter((s) => c[s] > 0)
    .map((s) => `${c[s]}${NBSP}${s}`)
    .join(', ');
}

// ---------- The latest review ----------

/** What the tie rule needs from a review: when, how it was rated, and the card's lastReviewAt before it. */
export type TieFields = Pick<Review, 'reviewTime' | 'rating' | 'lastReviewAt'>;

/** Picks one of three or more reviews tied at the same time, or null when it can't tell. */
export type Settle<R> = (tied: readonly R[]) => R | null;

export type Latest<R> = { kind: 'none' } | { kind: 'one'; review: R } | { kind: 'unsettled'; at: Date };

/**
 * D149: a card's latest stored review. The latest reviewTime wins. Ties happen when a tap is earlier than the
 * card's lastReviewAt (D23 dates the review at lastReviewAt): at time T, the review whose before-lastReviewAt is T
 * came after the one that set it, so when exactly one tied review has lastReviewAt = T, it's the latest. Otherwise
 * (three or more tied) `settle` decides (Review's replay), and without it, or when it can't, the result is
 * 'unsettled'. Never ordered by id: ids are random.
 */
export function latestOf<R extends TieFields>(reviews: readonly R[], settle?: Settle<R>): Latest<R> {
  let best = -Infinity;
  let tied: R[] = [];
  for (const r of reviews) {
    const t = r.reviewTime.getTime();
    if (t > best) {
      best = t;
      tied = [r];
    } else if (t === best) {
      tied.push(r);
    }
  }
  if (tied.length === 0) return { kind: 'none' };
  if (tied.length === 1) return { kind: 'one', review: tied[0] };
  const after = tied.filter((r) => r.lastReviewAt !== null && r.lastReviewAt.getTime() === best);
  if (after.length === 1) return { kind: 'one', review: after[0] };
  const picked = settle ? settle(tied) : null;
  return picked ? { kind: 'one', review: picked } : { kind: 'unsettled', at: new Date(best) };
}

/** Scheduling fields compared by value (dates by time). */
function sameSched(a: SchedFields, b: SchedFields): boolean {
  for (const key of SCHED_KEYS) {
    const x = a[key] as unknown;
    const y = b[key] as unknown;
    if (x instanceof Date || y instanceof Date) {
      if (!(x instanceof Date && y instanceof Date) || x.getTime() !== y.getTime()) return false;
    } else if (!Object.is(x ?? null, y ?? null)) {
      return false;
    }
  }
  return true;
}

/**
 * D149's replay for three or more tied reviews: each candidate, taken as the latest, is reviewed again from its
 * before-fields (the revlog's copy of the card, H5) with its rating at T; the one whose result equals the stored
 * card's scheduling fields is the latest. reps and lapses aren't in a revlog, so each candidate gets the counts it
 * would have had as the latest (the stored counts, less this review). Nothing is saved.
 */
export function replayTies(scheduler: Scheduler, stored: SchedFields): Settle<Review> {
  return (tied) => {
    const hits = tied.filter((r) => {
      const before: SchedFields = {
        stability: r.stability,
        stabilityFast: r.stabilityFast,
        difficulty: r.difficulty,
        dueAt: r.dueAt,
        lastReviewAt: r.lastReviewAt,
        state: r.state,
        scheduleStatus: r.scheduleStatus,
        cardId: r.cardId,
        reps: Math.max(0, stored.reps - 1),
        lapses: Math.max(0, stored.lapses - (r.rating === Rating.Again && r.state === State.Review ? 1 : 0)),
        scheduledDays: r.scheduledDays,
        learningStep: r.learningStep,
      } as SchedFields;
      try {
        return sameSched(reviewCard(scheduler, before, r.rating as Grade, r.reviewTime).card, stored);
      } catch {
        return false;
      }
    });
    // Two candidates can replay to the same fields (two same-day Agains on a Learning card): they're then
    // indistinguishable, and the latest's rating is theirs either way. Different ratings: unsettled.
    if (hits.length === 0) return null;
    return hits.every((h) => h.rating === hits[0].rating) ? hits[0] : null;
  };
}

/** D148: the card isn't New and its latest stored review is Again. An unsettled tie is no flag. */
export function missedLastTime<R extends TieFields>(card: Pick<SchedFields, 'state'>, reviewsOfCard: readonly R[], settle?: Settle<R>): boolean {
  if (isNewCard(card)) return false;
  const latest = latestOf(reviewsOfCard, settle);
  return latest.kind === 'one' && latest.review.rating === Rating.Again;
}

// ---------- Review's label map ----------

/**
 * A card's latest rating as Review keeps it: null when a tie couldn't be settled (no flag). R-D2 R17 (LS-19J O1):
 * `reps` is the card's reps when the entry was made, so a rating dated at the same lastReviewAt (a tap earlier than
 * it, D23) or its undo still shows the entry is stale.
 */
export interface LastRating {
  rating: Grade | null;
  reviewTime: Date;
  reps: number;
}

export type LastRatings = ReadonlyMap<string, LastRating>;

/**
 * D149: each card's latest rating from its **full** history, read in the same read transaction as the cards, never
 * the snapshot's 7 days. `cardIds`: those cards (reviews by the cardId index); `deckId`: a deck's cards (reviews by
 * the deckId index, the same history); neither: every card. A card with no reviews has no entry. Read-only.
 */
export async function lastRatings(db: NigiriDb, scheduler: Scheduler, scope: { cardIds?: readonly string[]; deckId?: string } = {}): Promise<Map<string, LastRating>> {
  const { cards, reviews } = await db.transaction('r', db.cards, db.reviews, async () => {
    let cards: Card[];
    if (scope.cardIds) cards = (await db.cards.bulkGet([...scope.cardIds])).filter((c): c is Card => c !== undefined);
    else if (scope.deckId !== undefined) cards = await db.cards.where('deckId').equals(scope.deckId).toArray();
    else cards = await db.cards.toArray();
    // A deck's cards never change deck and their reviews carry it (Restore refuses a review in another deck than its
    // card), so the deck's index reads the same full history in one getAll (a 20k-review deck: about 360 ms in
    // Chrome, where anyOf's cursor over 400 card ids took about 445 ms; tools/stats-bench.mjs).
    let reviews: Review[];
    if (scope.cardIds) reviews = await db.reviews.where('cardId').anyOf(cards.map((c) => c.id)).toArray();
    else if (scope.deckId !== undefined) reviews = await db.reviews.where('deckId').equals(scope.deckId).toArray();
    else reviews = await db.reviews.toArray();
    return { cards, reviews };
  });
  const byCard = new Map<string, Review[]>();
  for (const r of reviews) {
    const list = byCard.get(r.cardId);
    if (list) list.push(r);
    else byCard.set(r.cardId, [r]);
  }
  const out = new Map<string, LastRating>();
  for (const card of cards) {
    const list = byCard.get(card.id);
    if (!list) continue;
    const latest = latestOf(list, replayTies(scheduler, card));
    // R17: the card's reps from the same read transaction as its reviews.
    if (latest.kind === 'one') out.set(card.id, { rating: latest.review.rating as Grade, reviewTime: latest.review.reviewTime, reps: card.reps });
    else if (latest.kind === 'unsettled') out.set(card.id, { rating: null, reviewTime: latest.at, reps: card.reps });
  }
  return out;
}

/** The labels Review shows for a card: its stage, and Missed from its entry (the stored copy wins). */
export function labelsOf(card: Pick<SchedFields, 'state' | 'scheduledDays'>, entry: LastRating | undefined): { stage: Stage; missed: boolean } {
  return { stage: stageOf(card), missed: !isNewCard(card) && entry?.rating === Rating.Again };
}

/**
 * D149: the entry no longer matches the stored card (another window rated or undid it, or the first read failed):
 * the latest review's time is the card's lastReviewAt, so a difference means that card is read again. R17: with an
 * entry, a different reps is stale too (a rating tapped before lastReviewAt is dated at it, D23, and so is its undo).
 * No entry: stale when the card has a lastReviewAt.
 */
export function entryStale(card: Pick<SchedFields, 'lastReviewAt' | 'reps'>, entry: LastRating | undefined): boolean {
  const want = card.lastReviewAt ? card.lastReviewAt.getTime() : null;
  if (!entry) return want !== null;
  return want !== entry.reviewTime.getTime() || card.reps !== entry.reps;
}

/** After a saved rating: the card's latest rating is the one just saved, with the saved card's reps (R17). Pure. */
export function withRatingSaved(map: LastRatings, review: Pick<Review, 'cardId' | 'rating' | 'reviewTime'>, saved: Pick<SchedFields, 'reps'>): Map<string, LastRating> {
  const next = new Map(map);
  next.set(review.cardId, { rating: review.rating as Grade, reviewTime: review.reviewTime, reps: saved.reps });
  return next;
}

/**
 * After an undo (D126), whether the re-read works or the review carries on from withUndone: the previous latest
 * rating, kept with the undo record, goes back with its own reps (R17) (none: the card had no review before). Pure.
 */
export function withRatingUndone(map: LastRatings, undo: { cardId: string; prevLast: LastRating | null }): Map<string, LastRating> {
  const next = new Map(map);
  if (undo.prevLast) next.set(undo.cardId, undo.prevLast);
  else next.delete(undo.cardId);
  return next;
}

/** Merges a re-read's entries for `cardIds` (a card with no entry in `fresh` has none now). Pure. */
export function withRatingsReread(map: LastRatings, cardIds: readonly string[], fresh: LastRatings): Map<string, LastRating> {
  const next = new Map(map);
  for (const id of cardIds) {
    const e = fresh.get(id);
    if (e) next.set(id, e);
    else next.delete(id);
  }
  return next;
}
