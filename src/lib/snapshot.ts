// One read of everything Today, a deck page and a review session need. Small data (a few friends),
// so every card is read; reviews are read only for the last 7 local days, plus the full history of
// cards reviewed today (to tell "first seen today").
// R-C1 (D140): the notes too, in the same read transaction, joined in memory (notesById); a card's text
// is always faceOf(note, slot), never stored on the card.
import { getSettings, type Card, type Deck, type NigiriDb, type Note, type Review, type Settings, type Test } from './db';
import { needsRepair, repairOutsideZone } from './repair';
import { State, pickSched, type SchedFields } from './scheduler';
import { startOfLocalDay, startOfLocalDayOffset } from './time';
import { xpOf, type XpParts, type XpReview } from './xp';

export interface Snapshot {
  decks: Deck[];
  notes: Note[];
  /** Each note by its id, for faceOf (built here, never stored). */
  notesById: Map<string, Note>;
  cards: Card[];
  tests: Map<string, Test>;
  settings: Settings;
  /** Reviews since the start of the local day 6 days ago (D50's 7 days). */
  recentReviews: Review[];
  /** Earliest review of each card reviewed today. */
  firstReviewAt: Map<string, Date>;
  lastReviewAt: Date | null;
}

/**
 * Every read in one read-only transaction (v3 A5, LS-6), so a snapshot taken while a deck is being
 * deleted sees the deck either whole or gone, never its cards gone and its reviews still counted.
 * R-C1 pass 2 (D143(1)): when the read shows what an old tab leaves behind (needsRepair: a card without
 * noteId, a card with its own text, a note with no cards or no forward card, a kind that doesn't match its
 * cards), repairNotes runs and the snapshot is read once more. Never a loop: the second read isn't checked. A
 * repair that fails leaves the first read as it was. R-C2 §0.2 (CR-19H opt 1): the second read happens even
 * when this repair wrote nothing, since another caller (startup, another window) may have repaired meanwhile.
 */
export async function loadSnapshot(db: NigiriDb, now: Date): Promise<Snapshot> {
  const first = await readSnapshot(db, now);
  if (!needsRepair(first.notes, first.cards)) return first;
  try {
    await repairOutsideZone(db);
  } catch {
    return first;
  }
  return readSnapshot(db, now);
}

/**
 * The read itself, with no repair (loadSnapshot's first step). R-H §5.3: a Stats list's practice round reads through
 * this, so a round never writes anything, not even a repair.
 */
export async function readSnapshot(db: NigiriDb, now: Date): Promise<Snapshot> {
  const since = startOfLocalDayOffset(now, -6);
  const todayStart = startOfLocalDay(now).getTime();
  const { decks, notes, cards, testList, settings, recentReviews, last, firstReviewAt } = await db.transaction(
    'r',
    [db.decks, db.notes, db.cards, db.tests, db.settings, db.reviews],
    async () => {
      const [decks, notes, cards, testList, settings, recentReviews, last] = await Promise.all([
        db.decks.toArray(),
        db.notes.toArray(),
        db.cards.toArray(),
        db.tests.toArray(),
        getSettings(db),
        db.reviews.where('reviewTime').aboveOrEqual(since).toArray(),
        db.reviews.orderBy('reviewTime').last(),
      ]);
      const todayIds = [...new Set(recentReviews.filter((r) => r.reviewTime.getTime() >= todayStart).map((r) => r.cardId))];
      const firstReviewAt = new Map<string, Date>();
      if (todayIds.length > 0) {
        const theirs = await db.reviews.where('cardId').anyOf(todayIds).toArray();
        for (const r of theirs) {
          const prev = firstReviewAt.get(r.cardId);
          if (!prev || r.reviewTime.getTime() < prev.getTime()) firstReviewAt.set(r.cardId, r.reviewTime);
        }
      }
      return { decks, notes, cards, testList, settings, recentReviews, last, firstReviewAt };
    },
  );
  return {
    decks,
    notes,
    notesById: new Map(notes.map((n) => [n.id, n])),
    cards,
    tests: new Map(testList.map((t) => [t.deckId, t])),
    settings,
    recentReviews,
    firstReviewAt,
    lastReviewAt: last ? last.reviewTime : null,
  };
}

/**
 * When the re-read after a saved rating fails, the review screen carries on from its last snapshot
 * with the saved rating applied, the way loadSnapshot would have read it (LS-1 F1, CR-1 M5): the
 * card's new state, the review in the last 7 days, the latest review time, and, when the card was
 * new, its first review today, so Test mode's share counts it as first seen today. Pure.
 */
export function withSavedRating(old: Snapshot, saved: { card: Card; review: Review }): Snapshot {
  const { card, review } = saved;
  const firstReviewAt = new Map(old.firstReviewAt);
  // The revlog keeps the card as it was before the rating (H5): New means this was its first review.
  if (review.state === State.New && !firstReviewAt.has(card.id)) firstReviewAt.set(card.id, review.reviewTime);
  const last = old.lastReviewAt;
  return {
    ...old,
    cards: old.cards.map((c) => (c.id === card.id ? card : c)),
    recentReviews: old.recentReviews.some((r) => r.id === review.id) ? old.recentReviews : [...old.recentReviews, review],
    firstReviewAt,
    lastReviewAt: last && last.getTime() > review.reviewTime.getTime() ? last : review.reviewTime,
  };
}

/**
 * R-A (D133): when the re-read after a successful Undo fails, the review screen carries on from its last
 * snapshot with the undo applied, mirroring withSavedRating: the card gets its scheduling fields back,
 * the review leaves the last 7 days, and a card that's New again loses its "first seen today". Pure.
 */
export function withUndone(old: Snapshot, undo: { cardId: string; reviewId: string; before: SchedFields }): Snapshot {
  const dropped = old.recentReviews.find((r) => r.id === undo.reviewId);
  const recentReviews = old.recentReviews.filter((r) => r.id !== undo.reviewId);
  const firstReviewAt = new Map(old.firstReviewAt);
  if (undo.before.state === State.New) firstReviewAt.delete(undo.cardId);
  let lastReviewAt = old.lastReviewAt;
  if (dropped && lastReviewAt && lastReviewAt.getTime() === dropped.reviewTime.getTime()) {
    // The latest review was the one undone: the latest of the rest of the week, if there is one.
    let best: Date | null = null;
    for (const r of recentReviews) if (!best || r.reviewTime.getTime() > best.getTime()) best = r.reviewTime;
    lastReviewAt = best;
  }
  return {
    ...old,
    cards: old.cards.map((c) => (c.id === undo.cardId ? { ...c, ...pickSched(undo.before) } : c)),
    recentReviews,
    firstReviewAt,
    lastReviewAt,
  };
}

/**
 * D141: the notes with any card reviewed on `now`'s local day (from the last 7 days' reviews, through each
 * card's note; set-aside cards' reviews count too). computeDue's claims start from these. Pure.
 */
export function notesTodayOf(snap: Pick<Snapshot, 'cards' | 'recentReviews'>, now: Date): Set<string> {
  const from = startOfLocalDay(now).getTime();
  const to = startOfLocalDayOffset(now, 1).getTime();
  const noteOf = new Map(snap.cards.map((c) => [c.id, c.noteId]));
  const out = new Set<string>();
  for (const r of snap.recentReviews) {
    const t = r.reviewTime.getTime();
    if (t < from || t >= to) continue;
    const noteId = noteOf.get(r.cardId);
    if (noteId !== undefined) out.add(noteId);
  }
  return out;
}

/** R-C1: after the edit sheet saved a note's text, the review's snapshot shows the new text. Pure. */
export function withNote(old: Snapshot, note: Note): Snapshot {
  const notesById = new Map(old.notesById);
  notesById.set(note.id, note);
  return { ...old, notes: old.notes.map((n) => (n.id === note.id ? note : n)), notesById };
}

/** D73's XP right now, and every review it was counted from (for the streak on Done). One read. */
export async function loadXp(db: NigiriDb): Promise<{ xp: XpParts; reviews: XpReview[] }> {
  const [notes, cards, reviews] = await db.transaction('r', db.notes, db.cards, db.reviews, () =>
    Promise.all([db.notes.toArray(), db.cards.toArray(), db.reviews.toArray()]),
  );
  const lite = reviews.map((r) => ({ id: r.id, cardId: r.cardId, reviewTime: r.reviewTime, dueAt: r.dueAt }));
  return { xp: xpOf(cards, lite, notes), reviews: lite };
}
