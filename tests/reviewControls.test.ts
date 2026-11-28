// R-A review controls (D126, D133; mockups/r-a-plan.md §7, LS-19A's tests 1 to 16). Undo last rating,
// Skip for this session, Set card aside / Bring card back, Flag for later, the session record, and the
// backup fields. Vitest, fake-indexeddb and the real pinned ts-fsrs; T0 = 2026-11-09T15:00Z (10:00 in New York).
import { afterEach, describe, expect, it } from 'vitest';
import { Rating } from 'ts-fsrs';
import { checkBackup, exportBackupText, readAll, restoreBackup } from '../src/lib/backup';
import type { Card, NigiriDb } from '../src/lib/db';
import { cardsPerDay, streakOf } from '../src/lib/progress';
import { activeCards, computeDue, leftCount, pickNext, returningSoon, withoutSkipped } from '../src/lib/queue';
import { reviewKeyAction, type KeyContext, type KeyLike } from '../src/lib/reviewKeys';
import {
  addCard,
  bringBack,
  deleteNote,
  saveRating,
  setAside,
  setFlag,
  snapshotOf,
  undoRating,
  undoRecordOf,
  type RatingResult,
  type UndoRecord,
} from '../src/lib/saves';
import { SCHED_KEYS, pickSched, reviewCard } from '../src/lib/scheduler';
import {
  SESSION_KEY,
  continueOf,
  parseSession,
  preferredCard,
  readSession,
  sessionReviews,
  sessionValid,
  type SessionRecord,
} from '../src/lib/session';
import { loadSnapshot, withSavedRating, withUndone, type Snapshot } from '../src/lib/snapshot';
import { NBSP } from '../src/lib/copy';
import { asideNote } from '../src/lib/testCopy';
import { fitWithAside, tallyByDeck } from '../src/lib/testMode';
import { addDaysToKey, localDayKey } from '../src/lib/time';
import { bonusDays, xpOf, type XpCard, type XpReview } from '../src/lib/xp';
import { at, DAY, freshDb, makeCard, MIN, NO_NOTES, promptsIn, putDeck, saveText, scheduler, SEC, T0, textOf } from './helpers';

const open: NigiriDb[] = [];
async function db(): Promise<NigiriDb> {
  const d = await freshDb();
  open.push(d);
  return d;
}
afterEach(() => {
  while (open.length) open.pop()!.close();
  delete (globalThis as { localStorage?: unknown }).localStorage;
});

type Saved = Extract<RatingResult, { status: 'saved' }>;
function saved(r: RatingResult): Saved {
  if (r.status !== 'saved') throw new Error('expected a saved rating');
  return r;
}

/** Every store, for "changes nothing". */
const everything = (d: NigiriDb) => readAll(d);

/** A deck with `n` new cards A, B, C… made a second apart in writing order, at `made`. */
async function newCards(d: NigiriDb, n: number, made: Date = at(-DAY)) {
  const s = await scheduler();
  const deck = await putDeck(d);
  const list: Card[] = [];
  for (let i = 0; i < n; i++) {
    const { card } = await addCard(d, s, { deckId: deck.id, front: String.fromCharCode(65 + i), back: 'b' }, new Date(made.getTime() + i * SEC));
    list.push(card);
  }
  return { deck, cards: list };
}

describe('Undo last rating (D126)', () => {
  it('1: undoing Good on a new card puts its row back exactly, and leaves no review', async () => {
    const s = await scheduler();
    const d = await db();
    const deck = await putDeck(d);
    const { card } = await addCard(d, s, { deckId: deck.id, front: 'Mitosis', back: 'Cell division' }, T0);
    const before = await d.cards.get(card.id);
    const r = saved(await saveRating(d, s, snapshotOf(card), Rating.Good, at(10 * SEC)));
    expect(await undoRating(d, undoRecordOf(r))).toBe('undone');
    const after = (await d.cards.get(card.id))!;
    expect(after).toEqual(before);
    expect(after.state).toBe(0);
    expect(after.reps).toBe(0);
    expect(after.lastReviewAt).toBeNull();
    expect(after.dueAt.getTime()).toBe(T0.getTime());
    expect(await d.reviews.count()).toBe(0);
  });

  it('2: undoing a lapse restores lapses, stability, stabilityFast and difficulty exactly', async () => {
    const s = await scheduler();
    const d = await db();
    const deck = await putDeck(d);
    const { card } = await addCard(d, s, { deckId: deck.id, front: 'a', back: 'b' }, T0);
    const first = saved(await saveRating(d, s, snapshotOf(card), Rating.Good, T0));
    const due = first.card.dueAt;
    const reviewed = (await d.cards.get(card.id))!;
    const lapse = saved(await saveRating(d, s, snapshotOf(reviewed), Rating.Again, due));
    expect(lapse.card.lapses).toBe(reviewed.lapses + 1);
    expect(await undoRating(d, undoRecordOf(lapse))).toBe('undone');
    const back = (await d.cards.get(card.id))!;
    expect(back.lapses).toBe(reviewed.lapses);
    expect(back.stability).toBe(reviewed.stability);
    expect(back.stabilityFast).toBe(reviewed.stabilityFast);
    expect(back.difficulty).toBe(reviewed.difficulty);
    expect(pickSched(back)).toEqual(pickSched(reviewed));
    expect(await d.reviews.count()).toBe(1);
  });

  it('3: a second rating, a deleted card, a deleted review and a repeated undo each refuse and change nothing', async () => {
    const s = await scheduler();
    const d = await db();
    const { cards } = await newCards(d, 3);
    const [a, b, c] = cards;

    // A second rating since (another window rated it): 'changed'.
    const ra = saved(await saveRating(d, s, snapshotOf(a), Rating.Again, T0));
    saved(await saveRating(d, s, snapshotOf(ra.card), Rating.Good, at(2 * MIN)));
    let before = await everything(d);
    expect(await undoRating(d, undoRecordOf(ra))).toBe('changed');
    expect(await everything(d)).toEqual(before);

    // The card was deleted (its reviews went with it): 'missing'.
    const rb = saved(await saveRating(d, s, snapshotOf(b), Rating.Good, at(3 * MIN)));
    await deleteNote(d, b.id);
    before = await everything(d);
    expect(await undoRating(d, undoRecordOf(rb))).toBe('missing');
    expect(await everything(d)).toEqual(before);

    // The review is gone, or isn't that card's: 'missing'.
    const rc = saved(await saveRating(d, s, snapshotOf(c), Rating.Good, at(4 * MIN)));
    const otherReview = (await d.reviews.where('cardId').equals(a.id).first())!;
    before = await everything(d);
    expect(await undoRating(d, { ...undoRecordOf(rc), reviewId: otherReview.id })).toBe('missing');
    expect(await everything(d)).toEqual(before);
    await d.reviews.delete(rc.review.id);
    before = await everything(d);
    expect(await undoRating(d, undoRecordOf(rc))).toBe('missing');
    expect(await everything(d)).toEqual(before);

    // A repeated undo: the first works, the second refuses and changes nothing.
    const d2 = await db();
    const { cards: [x] } = await newCards(d2, 1);
    const rx = saved(await saveRating(d2, s, snapshotOf(x), Rating.Good, T0));
    const u: UndoRecord = undoRecordOf(rx);
    expect(await undoRating(d2, u)).toBe('undone');
    before = await everything(d2);
    expect(await undoRating(d2, u)).not.toBe('undone');
    expect(await everything(d2)).toEqual(before);
  });

  it('4: a text edit, a flag and a set-aside made after the rating survive the undo', async () => {
    const s = await scheduler();
    const d = await db();
    const { cards: [a] } = await newCards(d, 1);
    const r = saved(await saveRating(d, s, snapshotOf(a), Rating.Good, T0));
    await saveText(d, a.id, { front: 'Fixed front', back: 'Fixed back' });
    await setFlag(d, a.id, true, at(SEC));
    await setAside(d, a.id, at(2 * SEC));
    expect(await undoRating(d, undoRecordOf(r))).toBe('undone');
    const back = (await d.cards.get(a.id))!;
    expect(await textOf(d, a.id)).toEqual(['Fixed front', 'Fixed back']);
    expect(back.flaggedAt!.getTime()).toBe(at(SEC).getTime());
    expect(back.suspendedAt!.getTime()).toBe(at(2 * SEC).getTime());
    expect(pickSched(back)).toEqual(pickSched(a));
  });

  it('5: re-rating Good after an undo is a plain rating at the new tap, and a tap before lastReviewAt saves at lastReviewAt', async () => {
    const s = await scheduler();
    const d = await db();
    const { cards: [a] } = await newCards(d, 1, T0);
    const pre = (await d.cards.get(a.id))!;
    const r = saved(await saveRating(d, s, snapshotOf(a), Rating.Good, at(10 * SEC)));
    await undoRating(d, undoRecordOf(r));
    const restored = (await d.cards.get(a.id))!;
    const again = saved(await saveRating(d, s, snapshotOf(restored), Rating.Good, at(20 * SEC)));
    const reviews = await d.reviews.toArray();
    expect(reviews).toHaveLength(1);
    expect(reviews[0].reviewTime.getTime()).toBe(at(20 * SEC).getTime());
    expect(again.card.dueAt.getTime()).toBe(reviewCard(s, pre, Rating.Good, at(20 * SEC)).card.dueAt.getTime());

    // D23: a card last reviewed at L, rated later, undone, then re-rated with a tap before L saves at L.
    const studied = (await d.cards.get(a.id))!;
    const L = studied.lastReviewAt!;
    const later = saved(await saveRating(d, s, snapshotOf(studied), Rating.Again, new Date(L.getTime() + DAY)));
    await undoRating(d, undoRecordOf(later));
    const back = (await d.cards.get(a.id))!;
    expect(back.lastReviewAt!.getTime()).toBe(L.getTime());
    const early = saved(await saveRating(d, s, snapshotOf(back), Rating.Good, new Date(L.getTime() - 5 * SEC)));
    expect(early.review.reviewTime.getTime()).toBe(L.getTime());
  });

  it('6: Again at T0, undone at T0+5 s: the card is due at or before T0+5 s and nothing is "returning soon"', async () => {
    const s = await scheduler();
    const d = await db();
    const { cards: [a] } = await newCards(d, 1, at(-MIN));
    const r = saved(await saveRating(d, s, snapshotOf(a), Rating.Again, T0));
    expect(r.card.dueAt.getTime()).toBeGreaterThan(at(5 * SEC).getTime());
    await undoRating(d, undoRecordOf(r));
    const back = (await d.cards.get(a.id))!;
    expect(back.dueAt.getTime()).toBeLessThanOrEqual(at(5 * SEC).getTime());
    const snap = await loadSnapshot(d, at(5 * SEC));
    const sessionIds = new Set(sessionReviews(snap.recentReviews, 'all', T0.getTime()).map((x) => x.cardId));
    expect(sessionIds.size).toBe(0);
    expect(returningSoon(snap.cards, new Set([a.id]), at(5 * SEC))).toEqual([]);
    expect(computeDue({ cards: snap.cards, tests: snap.tests, firstReviewAt: snap.firstReviewAt, notesToday: NO_NOTES, now: at(5 * SEC) }).dueIds.has(a.id)).toBe(true);
  });

  it("7: with a test 5 days ahead and new cards A–J, Test mode's share goes {A,B} → {B} after rating A → {A,B} after the undo, and through withUndone", async () => {
    const s = await scheduler();
    const d = await db();
    const { deck, cards } = await newCards(d, 10);
    await d.tests.put({ deckId: deck.id, date: addDaysToKey(localDayKey(T0), 5) });
    const names = (snap: Snapshot, now: Date) => {
      const share = computeDue({ cards: snap.cards, tests: snap.tests, firstReviewAt: snap.firstReviewAt, notesToday: NO_NOTES, now }).shares.get(deck.id)!;
      return [...share.allowed].map((id) => promptsIn(snap.notes)(snap.cards.find((c) => c.id === id)!)).sort();
    };
    expect(names(await loadSnapshot(d, T0), T0)).toEqual(['A', 'B']);
    const r = saved(await saveRating(d, s, snapshotOf(cards[0]), Rating.Good, T0));
    const afterRating = await loadSnapshot(d, at(SEC));
    expect(names(afterRating, at(SEC))).toEqual(['B']);
    const u = undoRecordOf(r);
    await undoRating(d, u);
    expect(names(await loadSnapshot(d, at(2 * SEC)), at(2 * SEC))).toEqual(['A', 'B']);
    expect(names(withUndone(afterRating, u), at(2 * SEC))).toEqual(['A', 'B']);
  });

  it('8: withUndone(withSavedRating(S, r), u) equals S: cards, review ids and firstReviewAt', async () => {
    const s = await scheduler();
    const d = await db();
    const { cards: [a, b] } = await newCards(d, 2);
    // b was reviewed earlier today, so S already has a review and a first-seen time.
    saved(await saveRating(d, s, snapshotOf(b), Rating.Good, at(-2 * 60 * MIN)));
    const S = await loadSnapshot(d, T0);
    const r = saved(await saveRating(d, s, snapshotOf(a), Rating.Good, T0));
    const back = withUndone(withSavedRating(S, r), undoRecordOf(r));
    expect(back.cards).toEqual(S.cards);
    expect(back.recentReviews.map((x) => x.id).sort()).toEqual(S.recentReviews.map((x) => x.id).sort());
    expect(back.firstReviewAt).toEqual(S.firstReviewAt);
    expect(back.lastReviewAt).toEqual(S.lastReviewAt);
  });

  it("9: XP, the cards-per-day counts and the streak are the same after the undo as before the rating (the day's first review, and a midday one)", async () => {
    const s = await scheduler();
    const d = await db();
    const { cards } = await newCards(d, 4, at(-3 * DAY));
    // Yesterday: A and B reviewed, so there's a streak and a bonus history.
    saved(await saveRating(d, s, snapshotOf(cards[0]), Rating.Good, at(-DAY)));
    saved(await saveRating(d, s, snapshotOf(cards[1]), Rating.Again, at(-DAY + MIN)));
    const measure = async () => {
      const [all, reviews] = await Promise.all([d.cards.toArray(), d.reviews.toArray()]);
      const lite: XpReview[] = reviews.map((r) => ({ id: r.id, cardId: r.cardId, reviewTime: r.reviewTime, dueAt: r.dueAt }));
      const perDay = cardsPerDay(lite);
      return { xp: xpOf(all, lite, await d.notes.toArray()), perDay: [...perDay].sort(), streak: streakOf(perDay, at(3 * 60 * MIN)) };
    };
    // The day's first review.
    const beforeFirst = await measure();
    const first = saved(await saveRating(d, s, snapshotOf((await d.cards.get(cards[2].id))!), Rating.Good, T0));
    expect(await measure()).not.toEqual(beforeFirst);
    await undoRating(d, undoRecordOf(first));
    expect(await measure()).toEqual(beforeFirst);
    // A midday one, after a morning review that stays.
    saved(await saveRating(d, s, snapshotOf((await d.cards.get(cards[2].id))!), Rating.Good, T0));
    const beforeMid = await measure();
    const mid = saved(await saveRating(d, s, snapshotOf((await d.cards.get(cards[3].id))!), Rating.Hard, at(2 * 60 * MIN)));
    await undoRating(d, undoRecordOf(mid));
    expect(await measure()).toEqual(beforeMid);
  });
});

describe('Skip and Set aside (D133)', () => {
  async function tenWithTest() {
    const d = await db();
    const { deck, cards } = await newCards(d, 10);
    await d.tests.put({ deckId: deck.id, date: addDaysToKey(localDayKey(T0), 5) });
    return { d, deck, cards };
  }
  const letters = (snap: Snapshot, ids: Iterable<string>) => [...ids].map((id) => promptsIn(snap.notes)(snap.cards.find((c) => c.id === id)!)).sort();

  it("10: Skip A: the pick is B, the held-back set stays {C–J}, \"left\" drops by 1, and the deck's due count doesn't change", async () => {
    const { d, deck } = await tenWithTest();
    const snap = await loadSnapshot(d, T0);
    const res = computeDue({ cards: snap.cards, tests: snap.tests, firstReviewAt: snap.firstReviewAt, notesToday: NO_NOTES, now: T0 });
    const a = res.due[0];
    const q = promptsIn(snap.notes);
    expect(q(a)).toBe('A');
    const skipped = new Set([a.id]);
    const pick = pickNext(res.due, snap.cards, new Set(), T0, skipped);
    expect(pick.kind === 'card' && q(pick.card)).toBe('B');
    // Skip filters the output only: computeDue's input and result are the same with or without it.
    expect(letters(snap, res.heldBack)).toEqual(['C', 'D', 'E', 'F', 'G', 'H', 'I', 'J']);
    expect(withoutSkipped(res.due, skipped).map(q)).toEqual(['B']);
    expect(leftCount(res.due, snap.cards, new Set(), T0, skipped)).toBe(leftCount(res.due, snap.cards, new Set(), T0) - 1);
    expect(res.dueByDeck.get(deck.id)).toBe(2);
    expect(await d.reviews.count()).toBe(0);
  });

  it("11: Set aside A: allowed becomes {B,C}; the screens' fit check counts 35 → 30 cards (12 → 10 min with 1 day left, the note says 5); Set aside then Bring back leaves the schedule exactly equal", async () => {
    const { d, deck, cards } = await tenWithTest();
    const a = cards[0];
    const schedBefore = pickSched((await d.cards.get(a.id))!);
    expect(await setAside(d, a.id, T0)).toBe('saved');
    const snap = await loadSnapshot(d, T0);
    const share = computeDue({ cards: activeCards(snap.cards), tests: snap.tests, firstReviewAt: snap.firstReviewAt, notesToday: NO_NOTES, now: T0 }).shares.get(deck.id)!;
    expect(letters(snap, share.allowed)).toEqual(['B', 'C']);
    // computeDue leaves a set-aside card out even when it's handed one.
    expect(computeDue({ cards: snap.cards, tests: snap.tests, firstReviewAt: snap.firstReviewAt, notesToday: NO_NOTES, now: T0 }).dueIds.has(a.id)).toBe(false);

    // The fit check through the screens' own count (Today's Tests tile and the test screen both use
    // tallyByDeck and fitWithAside): 35 cards and 1 day left need 35 × 20 s = 11.7 → 12 min; with 5 set
    // aside, 30 → 10 min, and the note names the 5. Set-aside cards in a deck with no test aren't in it.
    const s = await scheduler();
    const tomorrow = { deckId: 'x', date: addDaysToKey(localDayKey(T0), 1) };
    const deckX = (aside: number) => Array.from({ length: 35 }, (_, i) => ({ ...makeCard(s, 'x', at(-DAY)), suspendedAt: i < aside ? T0 : null }));
    const noTest = Array.from({ length: 4 }, () => ({ ...makeCard(s, 'y', at(-DAY)), suspendedAt: T0 }));
    const tests = new Map([['x', tomorrow]]);
    const none = fitWithAside(['x', 'y'], tallyByDeck([...deckX(0), ...noTest]), tests, 60, T0);
    expect(none.fit.minutesNeeded).toBe(12);
    expect(none.aside).toBe(0);
    expect(asideNote(none.aside)).toBeNull();
    const five = fitWithAside(['x', 'y'], tallyByDeck([...deckX(5), ...noTest]), tests, 60, T0);
    expect(five.fit.minutesNeeded).toBe(10);
    expect(five.aside).toBe(5);
    expect(asideNote(five.aside)).toBe(`Not counting 5${NBSP}cards set aside.`);
    // The test screen: the date as typed, before it's saved, gives the same.
    const typed = fitWithAside(['x', 'y'], tallyByDeck([...deckX(5), ...noTest]), new Map(), 60, T0, tomorrow);
    expect([typed.fit.minutesNeeded, typed.aside]).toEqual([10, 5]);
    expect(tallyByDeck(deckX(5)).get('x')).toEqual({ active: 30, studied: 0, aside: 5 });

    expect(await bringBack(d, a.id, at(MIN))).toBe('saved');
    const back = (await d.cards.get(a.id))!;
    expect(pickSched(back)).toEqual(schedBefore);
    for (const key of SCHED_KEYS) expect(back[key]).toEqual(schedBefore[key]);
    expect(back.suspendedAt).toBeNull();
    expect(back.suspendedSpans).toEqual([{ from: T0, to: at(MIN) }]);
    // Set aside, Bring back and Flag on a card that's gone say so, and write nothing.
    expect(await setAside(d, 'gone', T0)).toBe('missing');
    expect(await bringBack(d, 'gone', T0)).toBe('missing');
    expect(await setFlag(d, 'gone', true, T0)).toBe('missing');
  });

  it('LS-19B: a second Set aside keeps the first time; Bring back closes one span; a second Bring back adds nothing; the schedule never moves', async () => {
    const d = await db();
    const { cards: [a] } = await newCards(d, 1);
    const sched = pickSched((await d.cards.get(a.id))!);
    expect(await setAside(d, a.id, T0)).toBe('saved');
    expect(await setAside(d, a.id, at(MIN))).toBe('saved');
    expect((await d.cards.get(a.id))!.suspendedAt).toEqual(T0);
    expect(await bringBack(d, a.id, at(2 * MIN))).toBe('saved');
    let back = (await d.cards.get(a.id))!;
    expect(back.suspendedAt).toBeNull();
    expect(back.suspendedSpans).toEqual([{ from: T0, to: at(2 * MIN) }]);
    expect(await bringBack(d, a.id, at(3 * MIN))).toBe('saved');
    back = (await d.cards.get(a.id))!;
    expect(back.suspendedAt).toBeNull();
    expect(back.suspendedSpans).toEqual([{ from: T0, to: at(2 * MIN) }]);
    expect(pickSched(back)).toEqual(sched);
  });

  it('12: a rating leaves suspendedAt, flaggedAt and suspendedSpans untouched', async () => {
    const s = await scheduler();
    const d = await db();
    const { cards: [a] } = await newCards(d, 1);
    await setFlag(d, a.id, true, at(-2 * MIN));
    await setAside(d, a.id, at(-MIN));
    await bringBack(d, a.id, at(-30 * SEC));
    await setAside(d, a.id, at(-10 * SEC));
    const marked = (await d.cards.get(a.id))!;
    const r = saved(await saveRating(d, s, snapshotOf(marked), Rating.Good, T0));
    const after = (await d.cards.get(a.id))!;
    expect(after.reps).toBe(1);
    expect(after.suspendedAt).toEqual(marked.suspendedAt);
    expect(after.flaggedAt).toEqual(marked.flaggedAt);
    expect(after.suspendedSpans).toEqual(marked.suspendedSpans);
    // An undo puts only the schedule back, so the marks stay too.
    await undoRating(d, undoRecordOf(r));
    const undone = (await d.cards.get(a.id))!;
    expect(undone.suspendedAt).toEqual(marked.suspendedAt);
    expect(undone.flaggedAt).toEqual(marked.flaggedAt);
    expect(undone.suspendedSpans).toEqual(marked.suspendedSpans);
  });

  it("13: the XP bonus with spans: a past day while set aside keeps its +20 after Bring back; today's +20 goes after Bring back", () => {
    // T0 is Monday 10:00 in New York. S was due and waiting from Saturday; A is reviewed on Sunday and today.
    const sat = at(-2 * DAY);
    const sun10 = at(-DAY);
    const rS: XpReview = { id: 's0', cardId: 's', reviewTime: sat, dueAt: at(-3 * DAY) };
    const rA1: XpReview = { id: 'a1', cardId: 'a', reviewTime: sun10, dueAt: at(-DAY - 60 * MIN) };
    const rA2: XpReview = { id: 'a2', cardId: 'a', reviewTime: T0, dueAt: at(-60 * MIN) };
    const reviews = [rS, rA1, rA2];
    const sunKey = localDayKey(sun10);
    const todayKey = localDayKey(T0);
    const setAsideAt = at(-DAY - 2 * 60 * MIN); // Sunday 08:00, before Sunday's first review
    const a: XpCard = { id: 'a', noteId: 'a', dueAt: at(5 * DAY) };
    const sOpen: XpCard = { id: 's', noteId: 's', dueAt: at(-DAY - 3 * 60 * MIN), suspendedAt: setAsideAt, suspendedSpans: [] };
    const sNever: XpCard = { id: 's', noteId: 's', dueAt: sOpen.dueAt };
    // Without the set-aside, S waits unreviewed on Sunday and today: no bonus either day.
    expect([...bonusDays([a, sNever], reviews)]).not.toContain(sunKey);
    expect([...bonusDays([a, sNever], reviews)]).not.toContain(todayKey);
    // Set aside (still open): both days earn it.
    const open = bonusDays([a, sOpen], reviews);
    expect(open.has(sunKey)).toBe(true);
    expect(open.has(todayKey)).toBe(true);
    // Brought back today at 11:00: Sunday keeps its +20, today's goes (S is waiting again at today's end).
    const sBack: XpCard = { id: 's', noteId: 's', dueAt: sOpen.dueAt, suspendedAt: null, suspendedSpans: [{ from: setAsideAt, to: at(60 * MIN) }] };
    const back = bonusDays([a, sBack], reviews);
    expect(back.has(sunKey)).toBe(true);
    expect(back.has(todayKey)).toBe(false);
    expect(xpOf([a, sBack], reviews, []).bonus).toBe(xpOf([a, sOpen], reviews, []).bonus - 20);
  });

  // LS-19B: the same history as test 13. Sunday's waiting set is {S} (A's first review is Sunday's own).
  function sundayHistory() {
    const rS: XpReview = { id: 's0', cardId: 's', reviewTime: at(-2 * DAY), dueAt: at(-3 * DAY) };
    const rA1: XpReview = { id: 'a1', cardId: 'a', reviewTime: at(-DAY), dueAt: at(-DAY - 60 * MIN) };
    const rA2: XpReview = { id: 'a2', cardId: 'a', reviewTime: T0, dueAt: at(-60 * MIN) };
    const a: XpCard = { id: 'a', noteId: 'a', dueAt: at(5 * DAY) };
    const sDue = at(-DAY - 3 * 60 * MIN); // Sunday 07:00, waiting since
    return { reviews: [rS, rA1, rA2], a, sDue, sunKey: localDayKey(at(-DAY)), todayKey: localDayKey(T0), satKey: localDayKey(at(-2 * DAY)) };
  }

  it("LS-19B: the day-end boundary. bonusDays asks whether S was set aside at Sunday's end (Monday 00:00 local) with from ≤ dayEnd < to: a span ending exactly at Monday 00:00 doesn't cover it; one ending 1 ms later does", () => {
    const { reviews, a, sDue, sunKey } = sundayHistory();
    const sun8 = at(-DAY - 2 * 60 * MIN); // Sunday 08:00 New York
    const monMidnight = at(-10 * 60 * MIN); // Monday 00:00 New York (T0 is 10:00)
    expect(localDayKey(monMidnight)).toBe(localDayKey(T0));
    expect(localDayKey(new Date(monMidnight.getTime() - 1))).toBe(sunKey);
    const endsAtMidnight: XpCard = { id: 's', noteId: 's', dueAt: sDue, suspendedAt: null, suspendedSpans: [{ from: sun8, to: monMidnight }] };
    const endsJustAfter: XpCard = { id: 's', noteId: 's', dueAt: sDue, suspendedAt: null, suspendedSpans: [{ from: sun8, to: new Date(monMidnight.getTime() + 1) }] };
    // Brought back at 00:00 exactly: waiting again at Sunday's end, so Sunday isn't a bonus day.
    expect(bonusDays([a, endsAtMidnight], reviews).has(sunKey)).toBe(false);
    // Brought back 1 ms after: still set aside at Sunday's end, so Sunday is a bonus day.
    expect(bonusDays([a, endsJustAfter], reviews).has(sunKey)).toBe(true);
  });

  it('LS-19B: a later Set aside never rewrites the past. Set aside on Monday at 09:00 (still open): every earlier day is as if it never was; today gets its +20 (S is set aside at today\'s end)', () => {
    const { reviews, a, sDue, sunKey, todayKey, satKey } = sundayHistory();
    const never: XpCard = { id: 's', noteId: 's', dueAt: sDue };
    const later: XpCard = { id: 's', noteId: 's', dueAt: sDue, suspendedAt: at(-60 * MIN), suspendedSpans: [] };
    const before = bonusDays([a, never], reviews);
    const after = bonusDays([a, later], reviews);
    expect(after.has(sunKey)).toBe(before.has(sunKey));
    expect(after.has(sunKey)).toBe(false);
    expect(after.has(satKey)).toBe(before.has(satKey));
    for (const key of before) if (key !== todayKey) expect(after.has(key)).toBe(true);
    for (const key of after) if (key !== todayKey) expect(before.has(key)).toBe(true);
    expect(before.has(todayKey)).toBe(false);
    expect(after.has(todayKey)).toBe(true);
    expect(xpOf([a, later], reviews, []).bonus).toBe(xpOf([a, never], reviews, []).bonus + 20);
  });
});

describe('The session record and Continue (D133)', () => {
  function fakeLocalStorage() {
    const m = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
    };
    return m;
  }
  const record = (over: Partial<SessionRecord> = {}): SessionRecord => ({
    v: 1,
    scope: 'all',
    early: false,
    startedAt: at(-10 * MIN).getTime(),
    dayKey: localDayKey(T0),
    current: null,
    skipped: [],
    startXp: null,
    startGoal: null,
    hadToday: false,
    startUnstudied: [],
    ...over,
  });

  it("14: the session's count is the in-scope reviews at or after startedAt, drops by 1 after an undo, and the record is discarded before it began or on another day", async () => {
    const s = await scheduler();
    const d = await db();
    const { deck, cards } = await newCards(d, 3);
    const other = await putDeck(d, 'Chemistry', 'yellow');
    const { card: chem } = await addCard(d, s, { deckId: other.id, front: 'Mole', back: '6.02e23' }, at(-DAY));
    // Before the session: not counted.
    saved(await saveRating(d, s, snapshotOf(cards[0]), Rating.Good, at(-20 * MIN)));
    const rec = record({ scope: deck.id });
    saved(await saveRating(d, s, snapshotOf(cards[1]), Rating.Good, at(-5 * MIN)));
    const last = saved(await saveRating(d, s, snapshotOf(cards[2]), Rating.Good, at(-4 * MIN)));
    // Another deck: not in this deck's scope.
    saved(await saveRating(d, s, snapshotOf(chem), Rating.Good, at(-3 * MIN)));
    const count = async () => sessionReviews((await loadSnapshot(d, T0)).recentReviews, rec.scope, rec.startedAt).length;
    expect(await count()).toBe(2);
    expect(sessionReviews((await loadSnapshot(d, T0)).recentReviews, 'all', rec.startedAt)).toHaveLength(3);
    await undoRating(d, undoRecordOf(last));
    expect(await count()).toBe(1);

    expect(sessionValid(rec, T0)).toBe(true);
    expect(sessionValid(rec, at(-11 * MIN))).toBe(false); // now < startedAt (a clock set back)
    expect(sessionValid(rec, at(DAY))).toBe(false); // the next day
    const store = fakeLocalStorage();
    store.set(SESSION_KEY, JSON.stringify(rec));
    expect(readSession(T0)).toEqual(rec);
    expect(readSession(at(-11 * MIN))).toBeNull();
    expect(readSession(at(DAY))).toBeNull();
    expect(continueOf(rec, await loadSnapshot(d, at(DAY)), at(DAY))).toBeNull();
    // Unreadable storage, or a record of the wrong shape, is no record.
    store.set(SESSION_KEY, '{not json');
    expect(readSession(T0)).toBeNull();
    expect(parseSession(JSON.stringify({ ...rec, v: 2 }))).toBeNull();
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
    };
    expect(readSession(T0)).toBeNull();
  });

  // That a reload writes nothing (still exactly 2 reviews, card 3 at its question) is checked in the real
  // browser, e2e j13's Continue journey (LS-19B): preferredCard is pure, so a count here couldn't fail.
  it('15: resume shows an unchanged current card at its question, not one rated in the meantime', async () => {
    const s = await scheduler();
    const d = await db();
    const { deck, cards } = await newCards(d, 3);
    const rec = record({ scope: deck.id, current: snapshotOf(cards[0]) });
    let snap = await loadSnapshot(d, T0);
    let due = computeDue({ cards: activeCards(snap.cards), tests: snap.tests, firstReviewAt: snap.firstReviewAt, notesToday: NO_NOTES, now: T0 }).due;
    expect(preferredCard(due, rec.current)?.id).toBe(cards[0].id);
    // Skipped (left out of the due list) or set aside: the normal pick.
    expect(preferredCard(withoutSkipped(due, new Set([cards[0].id])), rec.current)).toBeUndefined();
    // Another window rated it meanwhile: its reps changed, so it isn't shown.
    saved(await saveRating(d, s, snapshotOf(cards[0]), Rating.Again, at(-MIN)));
    snap = await loadSnapshot(d, T0);
    due = computeDue({ cards: activeCards(snap.cards), tests: snap.tests, firstReviewAt: snap.firstReviewAt, notesToday: NO_NOTES, now: T0 }).due;
    expect(due.some((c) => c.id === cards[0].id)).toBe(true); // Again: due again, but changed
    expect(preferredCard(due, rec.current)).toBeUndefined();
    // Continue counts what Review shows on arrival: 1 rated, 3 left (A due again after Again, B, C).
    const info = continueOf({ ...rec, startedAt: at(-2 * MIN).getTime() }, snap, T0)!;
    expect(info.reviewed).toBe(1);
    expect(info.left).toBe(3);
    expect(info.deckName).toBe('Biology');
    // With A skipped, one fewer is left.
    expect(continueOf({ ...rec, startedAt: at(-2 * MIN).getTime(), skipped: [cards[0].id] }, snap, T0)!.left).toBe(2);
  });

  it('D136: "N reviewed so far" counts different cards, as Done\'s "cards reviewed" does: A rated Again then Good, plus B Good, is 2', async () => {
    const s = await scheduler();
    const d = await db();
    const { deck, cards } = await newCards(d, 3);
    const [a, b] = cards;
    const rec = record({ scope: deck.id });
    const again = saved(await saveRating(d, s, snapshotOf(a), Rating.Again, at(-9 * MIN)));
    saved(await saveRating(d, s, snapshotOf(again.card), Rating.Good, at(-7 * MIN)));
    saved(await saveRating(d, s, snapshotOf(b), Rating.Good, at(-6 * MIN)));
    const snap = await loadSnapshot(d, T0);
    expect(sessionReviews(snap.recentReviews, deck.id, rec.startedAt)).toHaveLength(3);
    const info = continueOf(rec, snap, T0)!;
    expect(info.reviewed).toBe(2);
    expect(info.left).toBeGreaterThan(0); // C is still new
  });
});

describe('Backup with the marks (D133)', () => {
  it('16: missing fields read as null / []; the fields round-trip; a bad date or a span that ends before it starts is refused', async () => {
    const s = await scheduler();
    const d = await db();
    const { cards: [a, b] } = await newCards(d, 2, at(-DAY));
    await setAside(d, a.id, at(-2 * 60 * MIN));
    await bringBack(d, a.id, at(-60 * MIN));
    await setAside(d, a.id, at(-30 * MIN));
    await setFlag(d, b.id, true, at(-10 * MIN));
    // A card from before the marks (no fields at all).
    const old: Card = { ...(await d.cards.get(b.id))!, id: 'old-card', cardId: 'old-card', noteId: 'old-card' };
    delete old.suspendedAt;
    delete old.flaggedAt;
    delete old.suspendedSpans;
    await d.notes.add({ ...(await d.notes.get(b.id))!, id: 'old-card' });
    await d.cards.add(old);
    saved(await saveRating(d, s, snapshotOf(a), Rating.Good, T0));

    const text = await exportBackupText(d, T0);
    const file = JSON.parse(text);
    const fileOld = file.cards.find((c: { id: string }) => c.id === 'old-card');
    expect(fileOld.suspendedAt).toBeNull();
    expect(fileOld.flaggedAt).toBeNull();
    expect(fileOld.suspendedSpans).toEqual([]);

    const before = await readAll(d);
    const restored = await db();
    expect((await restoreBackup(restored, text)).ok).toBe(true);
    const after = await readAll(restored);
    const byId = (xs: Card[]) => [...xs].sort((x, y) => x.id.localeCompare(y.id));
    const norm = (c: Card) => ({ ...c, suspendedAt: c.suspendedAt ?? null, flaggedAt: c.flaggedAt ?? null, suspendedSpans: c.suspendedSpans ?? [] });
    expect(byId(after.cards)).toEqual(byId(before.cards).map(norm));
    const ra = after.cards.find((c) => c.id === a.id)!;
    expect(ra.suspendedAt).toEqual(at(-30 * MIN));
    expect(ra.suspendedSpans).toEqual([{ from: at(-2 * 60 * MIN), to: at(-60 * MIN) }]);
    expect(ra.suspendedSpans![0].from).toBeInstanceOf(Date);
    expect(after.cards.find((c) => c.id === b.id)!.flaggedAt).toEqual(at(-10 * MIN));

    // A file from before the marks: missing reads as nothing set aside, nothing flagged.
    const bare = structuredClone(file);
    for (const c of bare.cards) {
      delete c.suspendedAt;
      delete c.flaggedAt;
      delete c.suspendedSpans;
    }
    const checked = checkBackup(JSON.stringify(bare));
    expect(checked.ok).toBe(true);
    if (checked.ok) {
      for (const c of checked.data.cards) {
        expect(c.suspendedAt).toBeNull();
        expect(c.flaggedAt).toBeNull();
        expect(c.suspendedSpans).toEqual([]);
      }
    }

    const bad = (mutate: (c: Record<string, unknown>) => void) => {
      const f = structuredClone(file);
      mutate(f.cards[0]);
      return checkBackup(JSON.stringify(f));
    };
    for (const result of [
      bad((c) => (c.suspendedAt = 'last Tuesday')),
      bad((c) => (c.flaggedAt = 12)),
      bad((c) => (c.suspendedSpans = 'none')),
      bad((c) => (c.suspendedSpans = [{ from: 'yesterday', to: T0.toISOString() }])),
      bad((c) => (c.suspendedSpans = [{ from: at(MIN).toISOString(), to: T0.toISOString() }])),
    ]) {
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.message).toBe("A card has a date that isn't a real date.");
    }
    // Nothing was written by a check.
    expect(await readAll(restored)).toEqual(after);
  });
});

describe('Review keys (A08, D135)', () => {
  const key = (over: Partial<KeyLike> = {}): KeyLike => ({ key: ' ', code: 'Space', repeat: false, isComposing: false, keyCode: 32, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...over });
  const ctx = (over: Partial<KeyContext> = {}): KeyContext => ({ phase: 'question', overlayOpen: false, editableTarget: false, focusOk: true, finePointer: true, canUndo: true, ...over });

  it('Space shows the answer only at a question; 1–4 (keys, digit and numpad codes) rate only once it shows; Ctrl/⌘+Z undoes on fine pointers only', () => {
    expect(reviewKeyAction(key(), ctx())).toEqual({ kind: 'show' });
    expect(reviewKeyAction(key(), ctx({ phase: 'answer' }))).toBeNull();
    expect(reviewKeyAction(key({ key: '3', code: 'Digit3' }), ctx())).toBeNull();
    expect(reviewKeyAction(key({ key: '3', code: 'Digit3' }), ctx({ phase: 'answer' }))).toEqual({ kind: 'rate', grade: Rating.Good });
    expect(reviewKeyAction(key({ key: '&', code: 'Digit1' }), ctx({ phase: 'answer' }))).toEqual({ kind: 'rate', grade: Rating.Again });
    expect(reviewKeyAction(key({ key: 'End', code: 'Numpad1' }), ctx({ phase: 'answer' }))).toEqual({ kind: 'rate', grade: Rating.Again });
    expect(reviewKeyAction(key({ key: '4', code: 'Numpad4' }), ctx({ phase: 'answer' }))).toEqual({ kind: 'rate', grade: Rating.Easy });
    const z = key({ key: 'z', code: 'KeyZ', ctrlKey: true });
    expect(reviewKeyAction(z, ctx({ phase: 'done' }))).toEqual({ kind: 'undo' });
    expect(reviewKeyAction({ ...z, ctrlKey: false, metaKey: true }, ctx())).toEqual({ kind: 'undo' });
    expect(reviewKeyAction(z, ctx({ finePointer: false }))).toBeNull();
    expect(reviewKeyAction(z, ctx({ canUndo: false }))).toBeNull();
    expect(reviewKeyAction({ ...z, shiftKey: true }, ctx())).toBeNull();
  });

  it('a held key, a composition, an open sheet, a field, focus elsewhere or a modifier leaves the key alone', () => {
    const three = key({ key: '3', code: 'Digit3' });
    const answer = ctx({ phase: 'answer' });
    expect(reviewKeyAction({ ...three, repeat: true }, answer)).toBeNull();
    expect(reviewKeyAction({ ...three, isComposing: true }, answer)).toBeNull();
    expect(reviewKeyAction({ ...three, keyCode: 229 }, answer)).toBeNull();
    expect(reviewKeyAction(three, { ...answer, overlayOpen: true })).toBeNull();
    expect(reviewKeyAction(three, { ...answer, editableTarget: true })).toBeNull();
    expect(reviewKeyAction(three, { ...answer, focusOk: false })).toBeNull();
    expect(reviewKeyAction({ ...three, ctrlKey: true }, answer)).toBeNull();
    expect(reviewKeyAction({ ...three, altKey: true }, answer)).toBeNull();
    expect(reviewKeyAction(key({ key: 'Escape', code: 'Escape' }), answer)).toBeNull();
  });
});
