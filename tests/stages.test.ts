// R-D1 (D148, D149; LS-19I; mockups/r-d1-plan.md §6): stages and "Missed last time", on the real ts-fsrs 6.0.0 and
// the real saves. Fixed clock 2026-01-05T09:00Z (New York, tests/setup.ts). Also §0.3: Restore refuses an Also
// accept entry with a line break.
import { describe, expect, it } from 'vitest';
import { Rating } from 'ts-fsrs';
import { checkBackup, exportBackupText } from '../src/lib/backup';
import { NBSP } from '../src/lib/copy';
import type { Card, NigiriDb, Review } from '../src/lib/db';
import { addCard, createDeck, saveRating, snapshotOf, undoRating, undoRecordOf, setAside } from '../src/lib/saves';
import { State, newCardFields, reviewCard, type Grade, type Scheduler } from '../src/lib/scheduler';
import { loadSnapshot, withUndone } from '../src/lib/snapshot';
import {
  entryStale,
  labelsOf,
  lastRatings,
  latestOf,
  missedLastTime,
  replayTies,
  stageCounts,
  stageLine,
  stageOf,
  withRatingSaved,
  withRatingUndone,
  withRatingsReread,
  type LastRating,
} from '../src/lib/stages';
import { gapText, lastReviewText, nextReviewText } from '../src/lib/stageCopy';
import { freshDb, scheduler } from './helpers';

const NOW = new Date('2026-01-05T09:00:00Z');
const SEC = 1000;
const MIN = 60 * SEC;
const DAY = 86_400_000;
const ago = (ms: number) => new Date(NOW.getTime() - ms);
/** The phone's own time format, as the sheet uses it ("4:11 PM"). */
const clock = (d: Date) => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(d);

/** A stored Review card with its scheduling fields set by hand (LS-19I's fixtures). */
function reviewFixture(s: Scheduler, scheduledDays: number, lastAgo: number, extra: Partial<Card> = {}): Card {
  const created = ago(lastAgo + 10 * DAY);
  const base = newCardFields(s, 'fx', created);
  const last = ago(lastAgo);
  return {
    ...base,
    id: 'fx',
    deckId: 'd',
    noteId: 'fx',
    slot: 'fwd',
    createdAt: created,
    state: State.Review,
    reps: 4,
    lastReviewAt: last,
    scheduledDays,
    dueAt: new Date(last.getTime() + scheduledDays * DAY),
    stability: Math.max(1, scheduledDays),
    stabilityFast: Math.max(1, scheduledDays / 2),
    difficulty: 5,
    ...extra,
  };
}

async function deckWithCard(db: NigiriDb, s: Scheduler, front = 'Osmosis', at = ago(30 * DAY)) {
  const deck = await createDeck(db, { name: 'Biology', colour: 'green' }, at);
  const { card } = await addCard(db, s, { deckId: deck.id, front, back: 'Water moving' }, at);
  return { deck, card };
}

/** Rates the stored card through the real saveRating; returns the saved result. */
async function rateStored(db: NigiriDb, s: Scheduler, cardId: string, grade: Grade, tap: Date) {
  const stored = (await db.cards.get(cardId))!;
  const result = await saveRating(db, s, snapshotOf(stored), grade, tap);
  if (result.status !== 'saved') throw new Error('stale');
  return result;
}

async function missedInDb(db: NigiriDb, s: Scheduler, cardId: string): Promise<boolean> {
  const card = (await db.cards.get(cardId))!;
  const map = await lastRatings(db, s, { cardIds: [cardId] });
  return labelsOf(card, map.get(cardId)).missed;
}

/** Gives a stored review a new id (to contradict the true order): the record is moved, nothing else changes. */
async function reId(db: NigiriDb, review: Review, id: string) {
  await db.transaction('rw', db.reviews, async () => {
    await db.reviews.delete(review.id);
    await db.reviews.add({ ...review, id });
  });
}

describe('stageOf on stored cards (LS-19I fixtures)', () => {
  it('Review cards: 20.999 days is Young, 21 is Mature, whatever the clock says', async () => {
    const s = await scheduler();
    expect(stageOf(reviewFixture(s, 20.999, 1 * DAY))).toBe('young');
    expect(stageOf(reviewFixture(s, 21, 1 * DAY))).toBe('mature');
    // Overdue by 21 and by 400 days: still Mature (stageOf never reads the clock).
    expect(stageOf(reviewFixture(s, 21, 42 * DAY))).toBe('mature');
    expect(stageOf(reviewFixture(s, 21, 421 * DAY))).toBe('mature');
    // Made 300 days ago with a 3-day gap: Young (age doesn't count).
    expect(stageOf(reviewFixture(s, 3, 290 * DAY, { createdAt: ago(300 * DAY) }))).toBe('young');
    // A hand-edited Review card below 1 day reads as Young.
    expect(stageOf(reviewFixture(s, 0.5, 1 * DAY))).toBe('young');
  });

  it('set aside changes no stage, and the bar leaves set-aside cards out', async () => {
    const s = await scheduler();
    const mature = reviewFixture(s, 30, 1 * DAY);
    const asideCard = { ...mature, suspendedAt: ago(DAY) };
    expect(stageOf(asideCard)).toBe('mature');
    const fresh = { ...newCardFields(s, 'n', NOW), id: 'n', deckId: 'd', noteId: 'n', slot: 'fwd' as const, createdAt: NOW };
    const counts = stageCounts([mature, asideCard, fresh, reviewFixture(s, 5, DAY)]);
    expect(counts).toEqual({ mature: 1, young: 1, learning: 0, relearning: 0, new: 1 });
    expect(stageLine(counts)).toBe(`1${NBSP}mature, 1${NBSP}young, 1${NBSP}new`);
    expect(stageLine({ mature: 3, young: 3, learning: 2, relearning: 1, new: 3 })).toBe(`3${NBSP}mature, 3${NBSP}young, 2${NBSP}learning, 1${NBSP}relearning, 3${NBSP}new`);
    expect(stageLine({ mature: 0, young: 0, learning: 0, relearning: 0, new: 0 })).toBe('');
  });
});

describe('stages on the real ts-fsrs 6.0.0', () => {
  it('New + Again → Learning, 1 minute; New + Hard → Learning, 90 seconds', async () => {
    const s = await scheduler();
    const fresh = newCardFields(s, 'c', NOW);
    expect(stageOf(fresh)).toBe('new');
    const again = reviewCard(s, fresh, Rating.Again, NOW).card;
    expect(stageOf(again)).toBe('learning');
    expect(again.scheduledDays).toBeCloseTo(1 / 1440, 10);
    expect(again.dueAt.getTime() - NOW.getTime()).toBe(60_000);
    const hard = reviewCard(s, fresh, Rating.Hard, NOW).card;
    expect(stageOf(hard)).toBe('learning');
    expect(hard.scheduledDays).toBeCloseTo(1.5 / 1440, 10);
    expect(hard.dueAt.getTime() - NOW.getTime()).toBe(90_000);
  });

  it('Good at each due time: Young until the first gap of 21 days or more, then Mature; Again → Relearning + Missed', async () => {
    const s = await scheduler();
    let card = newCardFields(s, 'c', NOW);
    const reviews: Pick<Review, 'reviewTime' | 'rating' | 'lastReviewAt'>[] = [];
    let at = NOW;
    let goods = 0;
    while (goods < 50) {
      const { card: next, revlog } = reviewCard(s, card, Rating.Good, at);
      reviews.push(revlog);
      card = next;
      goods += 1;
      if (card.scheduledDays >= 21) break;
      // Every result before the line is Learning or Young, never Mature.
      expect(['learning', 'young']).toContain(stageOf(card));
      at = card.dueAt;
    }
    expect(card.scheduledDays).toBeGreaterThanOrEqual(21);
    expect(stageOf(card)).toBe('mature');
    expect(missedLastTime(card, reviews)).toBe(false);
    console.log(`R-D1: Mature after ${goods} Good ratings at each due time (scheduledDays ${card.scheduledDays.toFixed(2)})`);
    const lapse = reviewCard(s, card, Rating.Again, card.dueAt);
    expect(stageOf(lapse.card)).toBe('relearning');
    expect(missedLastTime(lapse.card, [...reviews, lapse.revlog])).toBe(true);
  });

  it('sweep: 200 seeded random sequences: every Review result is at least 1 day; every Again result is Learning or Relearning', async () => {
    const s = await scheduler();
    let seed = 1905;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    let reviewResults = 0;
    let againResults = 0;
    for (let n = 0; n < 200; n++) {
      let card = newCardFields(s, `s${n}`, NOW);
      let at = NOW.getTime();
      const steps = 5 + Math.floor(rand() * 20);
      for (let i = 0; i < steps; i++) {
        const grade = (1 + Math.floor(rand() * 4)) as Grade;
        // Sometimes on time, sometimes early, sometimes late (up to twice the gap).
        const gap = Math.max(0, card.dueAt.getTime() - at);
        at += Math.floor(gap * rand() * 2) + 1000;
        card = reviewCard(s, card, grade, new Date(at)).card;
        if (card.state === State.Review) {
          reviewResults += 1;
          expect(card.scheduledDays).toBeGreaterThanOrEqual(1);
          expect(['young', 'mature']).toContain(stageOf(card));
        }
        if (grade === Rating.Again) {
          againResults += 1;
          expect(['learning', 'relearning']).toContain(stageOf(card));
        }
      }
    }
    expect(reviewResults).toBeGreaterThan(100);
    expect(againResults).toBeGreaterThan(100);
  });
});

describe('S02: Missed last time through the real saves', () => {
  it('Again → Missed; Again then Hard, Good or Easy → cleared', async () => {
    const s = await scheduler();
    for (const then of [Rating.Hard, Rating.Good, Rating.Easy] as const) {
      const db = await freshDb();
      const { card } = await deckWithCard(db, s);
      await rateStored(db, s, card.id, Rating.Good, ago(20 * DAY));
      await rateStored(db, s, card.id, Rating.Again, ago(10 * DAY));
      expect(await missedInDb(db, s, card.id)).toBe(true);
      await rateStored(db, s, card.id, then, ago(10 * DAY - 2 * MIN));
      expect(await missedInDb(db, s, card.id)).toBe(false);
      db.close();
    }
  });

  it('Again, Good, Undo → Missed again (the undo record keeps the previous latest rating)', async () => {
    const s = await scheduler();
    const db = await freshDb();
    const { card } = await deckWithCard(db, s);
    await rateStored(db, s, card.id, Rating.Good, ago(20 * DAY));
    expect((await lastRatings(db, s, {})).get(card.id)?.rating).toBe(Rating.Good);
    await rateStored(db, s, card.id, Rating.Again, ago(10 * DAY));
    let map = await lastRatings(db, s, {});
    expect(labelsOf((await db.cards.get(card.id))!, map.get(card.id)).missed).toBe(true);
    // Review's path: the map entry before the rating goes with the undo record.
    const prevLast: LastRating | null = map.get(card.id) ?? null;
    const good = await rateStored(db, s, card.id, Rating.Good, ago(10 * DAY - 2 * MIN));
    map = withRatingSaved(map, good.review, good.card);
    expect(labelsOf(good.card, map.get(card.id)).missed).toBe(false);
    expect(await undoRating(db, undoRecordOf(good))).toBe('undone');
    map = withRatingUndone(map, { cardId: card.id, prevLast });
    const stored = (await db.cards.get(card.id))!;
    expect(labelsOf(stored, map.get(card.id))).toEqual({ stage: 'relearning', missed: true });
    expect(entryStale(stored, map.get(card.id))).toBe(false);
    // The stored history says the same.
    expect(await missedInDb(db, s, card.id)).toBe(true);
    db.close();
  });

  it('a first Again, then Undo → New, no flag (also through withUndone when the re-read fails)', async () => {
    const s = await scheduler();
    const db = await freshDb();
    const { card } = await deckWithCard(db, s);
    const snap = await loadSnapshot(db, ago(10 * DAY));
    let map = await lastRatings(db, s, {});
    const prevLast = map.get(card.id) ?? null;
    expect(prevLast).toBeNull();
    const again = await rateStored(db, s, card.id, Rating.Again, ago(10 * DAY));
    map = withRatingSaved(map, again.review, again.card);
    expect(labelsOf(again.card, map.get(card.id))).toEqual({ stage: 'learning', missed: true });
    const undo = undoRecordOf(again);
    expect(await undoRating(db, undo)).toBe('undone');
    map = withRatingUndone(map, { cardId: card.id, prevLast });
    // The fallback snapshot (withUndone) and the stored copy agree: New, no flag, the entry matches.
    const fallback = withUndone({ ...snap, cards: snap.cards.map((c) => (c.id === card.id ? again.card : c)), recentReviews: [again.review] }, undo);
    const fromFallback = fallback.cards.find((c) => c.id === card.id)!;
    expect(labelsOf(fromFallback, map.get(card.id))).toEqual({ stage: 'new', missed: false });
    expect(entryStale(fromFallback, map.get(card.id))).toBe(false);
    const stored = (await db.cards.get(card.id))!;
    expect(labelsOf(stored, map.get(card.id))).toEqual({ stage: 'new', missed: false });
    expect(await missedInDb(db, s, card.id)).toBe(false);
    db.close();
  });

  it('full history: Again 10 days ago and nothing since → Missed (the 7-day snapshot has no review of it)', async () => {
    const s = await scheduler();
    const db = await freshDb();
    const { card } = await deckWithCard(db, s);
    await rateStored(db, s, card.id, Rating.Good, ago(25 * DAY));
    await rateStored(db, s, card.id, Rating.Again, ago(10 * DAY));
    const snap = await loadSnapshot(db, NOW);
    expect(snap.recentReviews.some((r) => r.cardId === card.id)).toBe(false);
    expect(await missedInDb(db, s, card.id)).toBe(true);
    // Set aside doesn't change the labels.
    await setAside(db, card.id, NOW);
    expect(await missedInDb(db, s, card.id)).toBe(true);
    db.close();
  });
});

describe('ties at one reviewTime (a tap earlier than lastReviewAt, D23), never ordered by id', () => {
  /**
   * Both id orders (CR-19L F2): 'zyx' gives the latest review the smallest id, so it's read first by the cardId index;
   * 'xyz' gives it the largest, so it's read last. A rule that takes the first or the last tied review fails one of them.
   */
  const ORDERS = ['zyx', 'xyz'] as const;

  /** Two or three ratings saved through saveRating, each later one tapped before the card's lastReviewAt. */
  async function tied(grades: Grade[], order: (typeof ORDERS)[number]) {
    const s = await scheduler();
    const db = await freshDb();
    const { card } = await deckWithCard(db, s);
    const T = ago(5 * DAY);
    const saved: Review[] = [];
    for (let i = 0; i < grades.length; i++) {
      const r = await rateStored(db, s, card.id, grades[i], new Date(T.getTime() - i * 5 * SEC));
      expect(r.review.reviewTime.getTime()).toBe(T.getTime());
      saved.push(r.review);
    }
    // Ids chosen by `order`, never the order the ratings were saved in.
    for (let i = 0; i < saved.length; i++) await reId(db, saved[i], `${order[i]}-review`);
    const read = await db.reviews.where('cardId').equals(card.id).toArray();
    expect(read.map((r) => r.id)).toEqual([...saved.map((_, i) => `${order[i]}-review`)].sort());
    return { s, db, card };
  }

  it('Again then Good at T → cleared, with the latest read first and read last', async () => {
    for (const order of ORDERS) {
      const { s, db, card } = await tied([Rating.Again, Rating.Good], order);
      expect(await missedInDb(db, s, card.id), order).toBe(false);
      db.close();
    }
  });

  it('Good then Again at T → Missed, with the latest read first and read last', async () => {
    for (const order of ORDERS) {
      const { s, db, card } = await tied([Rating.Good, Rating.Again], order);
      expect(await missedInDb(db, s, card.id), order).toBe(true);
      db.close();
    }
  });

  it('a three-way tie: the replay picks the latest', async () => {
    for (const [grades, want] of [
      [[Rating.Good, Rating.Good, Rating.Again], true],
      [[Rating.Again, Rating.Again, Rating.Good], false],
      [[Rating.Good, Rating.Again, Rating.Easy], false],
    ] as [Grade[], boolean][]) {
      const { s, db, card } = await tied(grades, 'zyx');
      const reviews = await db.reviews.where('cardId').equals(card.id).toArray();
      // The ids alone can't tell, and lastReviewAt = T fits two of them: only the replay settles it.
      expect(reviews.filter((r) => r.lastReviewAt?.getTime() === reviews[0].reviewTime.getTime()).length).toBe(2);
      const stored = (await db.cards.get(card.id))!;
      const latest = latestOf(reviews, replayTies(s, stored));
      expect(latest.kind).toBe('one');
      expect(await missedInDb(db, s, card.id)).toBe(want);
      // Without the replay it stays unsettled, and that is no flag.
      expect(latestOf(reviews).kind).toBe('unsettled');
      expect(missedLastTime(stored, reviews)).toBe(false);
      db.close();
    }
  });
});

describe('R-D2 §0 R17 (LS-19J O1, test T9): an entry is stale when the card’s reps differ, though lastReviewAt matches', () => {
  it('Good at T, then Again tapped at T − 5 min (lastReviewAt T, reps 2): stale; re-read → Again, Missed; Undo → reps 1, the reps-2 entry stale; withRatingUndone → not stale, no flag', async () => {
    const s = await scheduler();
    const db = await freshDb();
    const { card } = await deckWithCard(db, s);
    const T = ago(5 * DAY);
    const good = await rateStored(db, s, card.id, Rating.Good, T);
    let map = withRatingSaved(new Map(), good.review, good.card);
    expect(entryStale(good.card, map.get(card.id))).toBe(false);
    // Review's path: the entry from before the next rating goes with the undo record.
    const prevLast: LastRating | null = map.get(card.id) ?? null;
    // Another window rates Again, tapped 5 minutes before T: D23 dates it at T, so lastReviewAt stays T.
    const again = await rateStored(db, s, card.id, Rating.Again, new Date(T.getTime() - 5 * MIN));
    expect(again.review.reviewTime.getTime()).toBe(T.getTime());
    let stored = (await db.cards.get(card.id))!;
    expect(stored.lastReviewAt?.getTime()).toBe(T.getTime());
    expect(stored.reps).toBe(2);
    // The Good entry no longer matches the stored card: reps 1 against 2.
    expect(entryStale(stored, map.get(card.id))).toBe(true);
    expect(prevLast).toEqual({ rating: Rating.Good, reviewTime: T, reps: 1 });
    // The re-read (lastRatings by cardIds, as Review does) finds the Again, with the card's reps from the same read.
    map = withRatingsReread(map, [card.id], await lastRatings(db, s, { cardIds: [card.id] }));
    expect(map.get(card.id)).toEqual({ rating: Rating.Again, reviewTime: T, reps: 2 });
    expect(labelsOf(stored, map.get(card.id)).missed).toBe(true);
    expect(entryStale(stored, map.get(card.id))).toBe(false);
    // Undo the Again: the card is back to reps 1 with lastReviewAt still T, so the reps-2 entry is stale.
    expect(await undoRating(db, undoRecordOf(again))).toBe('undone');
    stored = (await db.cards.get(card.id))!;
    expect(stored.lastReviewAt?.getTime()).toBe(T.getTime());
    expect(stored.reps).toBe(1);
    expect(entryStale(stored, map.get(card.id))).toBe(true);
    map = withRatingUndone(map, { cardId: card.id, prevLast });
    expect(entryStale(stored, map.get(card.id))).toBe(false);
    expect(labelsOf(stored, map.get(card.id)).missed).toBe(false);
    expect(await missedInDb(db, s, card.id)).toBe(false);
    // No entry (no review yet): unchanged, stale only when the card has a lastReviewAt.
    expect(entryStale({ lastReviewAt: null, reps: 0 }, undefined)).toBe(false);
    expect(entryStale(stored, undefined)).toBe(true);
    db.close();
  });
});

describe('the info sheet’s facts (D149)', () => {
  it('Last review, Gap set last time and Next review by stage', async () => {
    const s = await scheduler();
    const fresh = { ...newCardFields(s, 'n', NOW), suspendedAt: null };
    expect(lastReviewText(fresh, NOW)).toBe('Not studied yet');
    expect(gapText(fresh)).toBeNull();
    expect(nextReviewText(fresh, NOW)).toBe('Due now');

    const young = { ...reviewFixture(s, 12.7, 13 * DAY), suspendedAt: null };
    // The year shows only when it isn't this year's (as Settings' "Last exported" line).
    expect(lastReviewText(young, NOW)).toBe('Dec 23, 2025');
    expect(lastReviewText(young, ago(10 * DAY))).toBe('Dec 23');
    expect(gapText(young)).toBe(`about 12${NBSP}days`);
    expect(gapText({ ...young, scheduledDays: 1.2 })).toBe(`about 1${NBSP}day`);
    expect(nextReviewText(young, NOW)).toBe('Due now');
    expect(nextReviewText({ ...young, dueAt: new Date(NOW.getTime() + 3 * DAY) }, NOW)).toBe('Jan 8');
    expect(nextReviewText({ ...young, suspendedAt: ago(DAY) }, NOW)).toBe('Set aside');
    // 20.6 days: Young on the badge, "about 20 days" on the sheet (rounding down keeps them in step).
    expect(gapText({ ...young, scheduledDays: 20.6 })).toBe(`about 20${NBSP}days`);

    // Relearning, rated a minute ago today: the date and time, and the 1-minute gap.
    const mature = reviewFixture(s, 30, 30 * DAY);
    const lapse = { ...mature, ...reviewCard(s, mature, Rating.Again, ago(MIN)).card, suspendedAt: null };
    expect(stageOf(lapse)).toBe('relearning');
    expect(lastReviewText(lapse, NOW)).toBe(`Today, ${clock(ago(MIN))}`);
    expect(gapText(lapse)).toBe(`1${NBSP}min`);
    expect(nextReviewText(lapse, NOW)).toBe('Due now');
    expect(nextReviewText(lapse, ago(30 * SEC))).toBe(`Today, ${clock(NOW)}`);
  });
});

describe('R-D1 §0.3: Restore refuses an Also accept entry with a line break (CR-19K)', () => {
  it('a hand-edited file with "a\\nb" in acceptBack is not restored', async () => {
    const s = await scheduler();
    const db = await freshDb();
    const deck = await createDeck(db, { name: 'Spanish', colour: 'blue' }, NOW);
    await addCard(db, s, { deckId: deck.id, front: 'yes', back: 'sí', type: true, acceptBack: ['si'] }, NOW);
    const text = await exportBackupText(db, NOW);
    expect(checkBackup(text).ok).toBe(true);
    const file = JSON.parse(text) as { notes: { acceptBack?: string[] }[] };
    file.notes[0].acceptBack = ['si', 'sí\nyes'];
    const broken = checkBackup(JSON.stringify(file));
    expect(broken.ok).toBe(false);
    if (!broken.ok) expect(broken.message).toBe('A card has another way to write its answer that takes more than one line.');
    file.notes[0].acceptBack = ['si\r'];
    expect(checkBackup(JSON.stringify(file)).ok).toBe(false);
    db.close();
  });
});
