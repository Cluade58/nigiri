// R-D1 (D148, D149; LS-19I; mockups/r-d1-plan.md §1, §6): the deck history reader and deckStats, on the real saves
// and ts-fsrs 6.0.0. Fixed clock 2026-01-05T09:00Z. Days are local calendar days (D58): one test runs in London
// across 2026-03-29, when the clocks go forward. The 20k-review budget's browser numbers come from
// tools/stats-bench.mjs; here the pure pass is timed on the same size.
import { afterEach, describe, expect, it } from 'vitest';
import { Rating } from 'ts-fsrs';
import type { Card } from '../src/lib/db';
import { addCard, createDeck, deleteNote, saveRating, setAside, snapshotOf } from '../src/lib/saves';
import { newCardFields, reviewCard, type Grade } from '../src/lib/scheduler';
import { deckStats, readDeckHistory, type HistoryReview } from '../src/lib/stats';
import { freshDb, scheduler } from './helpers';

const NOW = new Date('2026-01-05T09:00:00Z');
const MIN = 60_000;
const DAY = 86_400_000;
const ago = (ms: number) => new Date(NOW.getTime() - ms);

const ORIGINAL_TZ = process.env.TZ;
afterEach(() => {
  process.env.TZ = ORIGINAL_TZ;
});

describe('readDeckHistory + deckStats', () => {
  it('counts stages over cards not set aside, Missed and Studied, and leaves a deleted note’s answers out', async () => {
    const s = await scheduler();
    const db = await freshDb();
    const deck = await createDeck(db, { name: 'Biology', colour: 'green' }, ago(40 * DAY));
    const other = await createDeck(db, { name: 'Chemistry', colour: 'yellow' }, ago(40 * DAY));
    const add = async (front: string, deckId = deck.id) => (await addCard(db, s, { deckId, front, back: 'b' }, ago(40 * DAY))).card;
    const rate = async (card: Card, grade: Grade, at: Date) => {
      const stored = (await db.cards.get(card.id))!;
      const r = await saveRating(db, s, snapshotOf(stored), grade, at);
      if (r.status !== 'saved') throw new Error('stale');
    };
    const young = await add('Young');
    await rate(young, Rating.Good, ago(1 * DAY));
    const missed = await add('Missed');
    await rate(missed, Rating.Good, ago(30 * DAY));
    await rate(missed, Rating.Again, ago(20 * DAY));
    const missedAside = await add('Missed, set aside');
    await rate(missedAside, Rating.Again, ago(3 * DAY));
    await setAside(db, missedAside.id, ago(2 * DAY));
    await add('New');
    const gone = await add('Deleted later');
    await rate(gone, Rating.Again, ago(2 * DAY));
    await rate(gone, Rating.Good, ago(2 * DAY - 2 * MIN));
    // Another deck's answers never count here.
    const chem = await add('Mole', other.id);
    await rate(chem, Rating.Easy, ago(1 * DAY));

    let h = await readDeckHistory(db, deck.id);
    expect(Object.keys(h.reviews[0]).sort()).toEqual(['cardId', 'lastReviewAt', 'rating', 'reviewTime']);
    let st = deckStats(h.cards, h.reviews, NOW);
    expect(st.total).toBe(5);
    expect(st.setAside).toBe(1);
    expect(st.active).toBe(4);
    expect(st.stages.young + st.stages.mature + st.stages.learning + st.stages.relearning + st.stages.new + st.setAside).toBe(st.total);
    expect(st.missed).toBe(1); // the set-aside one isn't counted
    expect(st.studied).toBe(3);
    expect(st.ranges[90].answers).toBe(6);
    expect(st.ranges[7].answers).toBe(4);

    // Deleting a note deletes its cards' reviews: its answers disappear from every count.
    expect(await deleteNote(db, gone.noteId)).toBe('deleted');
    h = await readDeckHistory(db, deck.id);
    st = deckStats(h.cards, h.reviews, NOW);
    expect(st.total).toBe(4);
    expect(st.ranges[90].answers).toBe(4);
    expect(st.ranges[7].answers).toBe(2);
    expect(st.ranges[7].cards).toBe(2);
    // And a review whose card isn't in the list (as if left behind) counts nowhere.
    const stray: HistoryReview = { cardId: 'gone', reviewTime: ago(DAY), rating: Rating.Again, lastReviewAt: null };
    expect(deckStats(h.cards, [...h.reviews, stray], NOW).ranges[90].answers).toBe(4);
    db.close();
  });

  it('A13: four grades on one card are 4 answers and 1 card; 7 and 30 days are slices of the 90', async () => {
    const s = await scheduler();
    let card: Card = { ...newCardFields(s, 'c', ago(10 * DAY)), id: 'c', deckId: 'd', noteId: 'c', slot: 'fwd', createdAt: ago(10 * DAY) };
    const reviews: HistoryReview[] = [];
    const times = [ago(3 * DAY), ago(3 * DAY - MIN), ago(3 * DAY - 3 * MIN), ago(3 * DAY - 10 * MIN)];
    [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy].forEach((g, i) => {
      const r = reviewCard(s, card, g as Grade, times[i]);
      reviews.push({ cardId: 'c', reviewTime: r.revlog.reviewTime, rating: r.revlog.rating, lastReviewAt: r.revlog.lastReviewAt });
      card = { ...card, ...r.card };
    });
    // One more, 20 days ago, on a second card: in 30 and 90, not in 7.
    const other: Card = { ...card, id: 'o', noteId: 'o' };
    reviews.push({ cardId: 'o', reviewTime: ago(20 * DAY), rating: Rating.Good, lastReviewAt: null });
    const st = deckStats([card, other], reviews, NOW);
    expect(st.ranges[7]).toEqual({ answers: 4, byButton: [1, 1, 1, 1], cards: 1 });
    expect(st.ranges[30]).toEqual({ answers: 5, byButton: [1, 1, 2, 1], cards: 2 });
    expect(st.ranges[90].answers).toBe(5);
    expect(st.days).toHaveLength(90);
    expect(st.days[89].key).toBe('2026-01-05');
    expect(st.days[86].byButton).toEqual([1, 1, 1, 1]);
    const sum = st.days.slice(-30).reduce((n, d) => n + d.byButton.reduce((a, b) => a + b, 0), 0);
    expect(sum).toBe(st.ranges[30].answers);
  });

  it('zero cards: no percentages (and nothing divided by zero)', () => {
    const st = deckStats([], [], NOW);
    expect(st.total).toBe(0);
    expect(st.shares).toBeNull();
    expect(st.ranges[90]).toEqual({ answers: 0, byButton: [0, 0, 0, 0], cards: 0 });
  });

  it('all cards set aside: no percentages either; one active card: its stage is 100%', async () => {
    const s = await scheduler();
    const c: Card = { ...newCardFields(s, 'c', NOW), id: 'c', deckId: 'd', noteId: 'c', slot: 'fwd', createdAt: NOW };
    expect(deckStats([{ ...c, suspendedAt: NOW }], [], NOW).shares).toBeNull();
    expect(deckStats([c], [], NOW).shares).toEqual({ mature: 0, young: 0, learning: 0, relearning: 0, new: 1 });
  });

  it('local days in London across 2026-03-29 (the clocks go forward): each answer lands on its own calendar day', () => {
    process.env.TZ = 'Europe/London';
    const now = new Date('2026-03-30T12:00:00Z'); // 13:00 BST on Monday 30 March
    const review = (iso: string): HistoryReview => ({ cardId: 'c', reviewTime: new Date(iso), rating: Rating.Good, lastReviewAt: null });
    const cards = [{ id: 'c', deckId: 'd', noteId: 'c', slot: 'fwd', state: 2, scheduledDays: 3, suspendedAt: null } as unknown as Card];
    const st = deckStats(
      cards,
      [
        review('2026-03-28T23:30:00Z'), // 23:30 GMT, Saturday 28
        review('2026-03-29T00:30:00Z'), // 00:30 GMT, Sunday 29
        review('2026-03-29T22:59:00Z'), // 23:59 BST, Sunday 29 (the 23-hour day)
        review('2026-03-29T23:00:00Z'), // 00:00 BST, Monday 30
      ],
      now,
    );
    const byKey = new Map(st.days.map((d) => [d.key, d.byButton[2]]));
    expect(st.days[89].key).toBe('2026-03-30');
    expect(byKey.get('2026-03-28')).toBe(1);
    expect(byKey.get('2026-03-29')).toBe(2);
    expect(byKey.get('2026-03-30')).toBe(1);
    // 90 distinct consecutive days.
    expect(new Set(st.days.map((d) => d.key)).size).toBe(90);
  });

  it('the 20k-review budget: one pass over 20,000 reviews (timed here; the browser timing is tools/stats-bench.mjs)', () => {
    const cards: Card[] = [];
    const reviews: HistoryReview[] = [];
    for (let i = 0; i < 400; i++) {
      const id = `c${i}`;
      cards.push({ id, deckId: 'd', noteId: id, slot: 'fwd', state: 2, scheduledDays: i % 40, suspendedAt: null } as unknown as Card);
      let last: Date | null = null;
      for (let k = 0; k < 50; k++) {
        const t = ago(350 * DAY - k * 7 * DAY - i * MIN);
        reviews.push({ cardId: id, reviewTime: t, rating: ((i + k) % 4) + 1, lastReviewAt: last } as HistoryReview);
        last = t;
      }
    }
    const t0 = performance.now();
    const st = deckStats(cards, reviews, NOW);
    const ms = performance.now() - t0;
    console.log(`R-D1 budget (Node, pure pass): deckStats over ${reviews.length} reviews took ${ms.toFixed(1)} ms`);
    expect(st.ranges[90].answers).toBeGreaterThan(0);
    expect(ms).toBeLessThan(300);
  });
});
