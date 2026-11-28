// R-D2 (D158; mockups/r-d2-plan.md §B, LS-21A): the Stats page's numbers. T1–T7 run on the real saves and ts-fsrs
// 6.0.0 (fake-indexeddb); T5 and T6 set their own time zone. Every count is its list's length (R2), siblings count as
// cards (R1), answers cover the full history (R7, R8), weeks start on Monday from day keys (R12), percentages per R14
// and Due now is the deck page's number (R6). T10, the browser budget, is tools/stats-bench.mjs.
import { afterEach, describe, expect, it } from 'vitest';
import { Rating } from 'ts-fsrs';
import type { Card, NigiriDb } from '../src/lib/db';
import { deckDue, deckRowsOf } from '../src/lib/deckRows';
import { bringBack, createDeck, saveCards, saveNoteText, saveRating, saveTest, setAside, snapshotOf, undoRating, undoRecordOf } from '../src/lib/saves';
import { State, type Grade } from '../src/lib/scheduler';
import { loadSnapshot } from '../src/lib/snapshot';
import { STAGE_ORDER } from '../src/lib/stages';
import { answersIn, deckStats, readDeckHistory, shareText, weeksOf, type DeckStats, type HistoryReview, type StatsGroup } from '../src/lib/stats';
import { addDaysToKey, localDayKey } from '../src/lib/time';
import { freshDb, scheduler } from './helpers';

const NOW = new Date('2026-11-28T15:00:00Z'); // 10:00 on Saturday 28 November in New York
const MIN = 60_000;
const H = 60 * MIN;
const DAY = 86_400_000;
const ago = (ms: number) => new Date(NOW.getTime() - ms);

const ORIGINAL_TZ = process.env.TZ;
afterEach(() => {
  process.env.TZ = ORIGINAL_TZ;
});

const GROUPS: StatsGroup[] = ['mature', 'young', 'learning', 'relearning', 'new', 'setAside', 'missed', 'studied'];

/** R2/R3 by construction, checked: counts are list lengths; stages + Set aside partition the deck; subsets hold. */
function expectConsistent(st: DeckStats, cardIds: readonly string[]) {
  for (const s of STAGE_ORDER) expect(st.stages[s]).toBe(st.lists[s].length);
  expect(st.setAside).toBe(st.lists.setAside.length);
  expect(st.missed).toBe(st.lists.missed.length);
  expect(st.studied).toBe(st.lists.studied.length);
  const parts = [...STAGE_ORDER.flatMap((s) => st.lists[s]), ...st.lists.setAside];
  expect(parts).toHaveLength(st.total);
  expect(new Set(parts).size).toBe(st.total);
  expect(new Set(parts)).toEqual(new Set(cardIds));
  for (const g of GROUPS) expect(new Set(st.lists[g]).size).toBe(st.lists[g].length);
  const studied = new Set(st.lists.studied);
  for (const id of st.lists.missed) expect(studied.has(id)).toBe(true);
  expect(st.studied).toBe(st.active - st.stages.new);
  for (const id of st.lists.studied) expect(st.lists.new.includes(id) || st.lists.setAside.includes(id)).toBe(false);
  // The day buckets and the weeks add up to the ranges (R7, R12).
  for (const n of [7, 30, 90] as const) {
    const days = st.days.slice(-n);
    expect(days.reduce((a, d) => a + answersIn(d.byButton), 0)).toBe(st.ranges[n].answers);
    expect(answersIn(st.ranges[n].byButton)).toBe(st.ranges[n].answers);
  }
  const weeks = weeksOf(st.days);
  for (let b = 0; b < 4; b++) expect(weeks.reduce((a, w) => a + w.byButton[b], 0)).toBe(st.ranges[90].byButton[b]);
}

async function rateStored(db: NigiriDb, cardId: string, grade: Grade, at: Date) {
  const s = await scheduler();
  const stored = (await db.cards.get(cardId))!;
  const r = await saveRating(db, s, snapshotOf(stored), grade, at);
  if (r.status !== 'saved') throw new Error('stale');
  return r;
}

async function statsOf(db: NigiriDb, deckId: string) {
  const h = await readDeckHistory(db, deckId);
  return { h, st: deckStats(h.cards, h.reviews, NOW, h.notes) };
}

const CLOZE = 'The {{c1::mitochondria}} turns {{c2::glucose}} and oxygen into {{c3::ATP}}.';

/** T1's deck: a 3-blank Cloze note, a Reverse note and a Basic note (6 cards), all New. */
async function siblingsDeck(db: NigiriDb) {
  const s = await scheduler();
  const deck = await createDeck(db, { name: 'AP Bio unit 4', colour: 'green' }, ago(20 * DAY));
  const { results } = await saveCards(
    db,
    s,
    [
      { id: 'cloze', deckId: deck.id, front: CLOZE, back: '', cloze: true },
      { id: 'osmosis', deckId: deck.id, front: 'Osmosis', back: 'Water moving across a membrane', both: true },
      { id: 'basic', deckId: deck.id, front: 'Cristae', back: 'The folds of the inner membrane' },
    ],
    ago(10 * DAY),
  );
  const [cloze, reverse, basic] = results;
  const slot = (cards: Card[], name: string) => cards.find((c) => c.slot === name)!;
  return {
    deck,
    c1: slot(cloze.cards, 'c1'),
    c2: slot(cloze.cards, 'c2'),
    c3: slot(cloze.cards, 'c3'),
    fwd: slot(reverse.cards, 'fwd'),
    rev: slot(reverse.cards, 'rev'),
    basic: basic.card,
  };
}

describe('R-D2 Stats numbers', () => {
  it('T1 siblings: a Cloze note with 3 blanks, a Reverse note and a Basic note are 6 cards, each counted once', async () => {
    const db = await freshDb();
    const d = await siblingsDeck(db);
    await rateStored(db, d.c1.id, Rating.Again, ago(2 * DAY));
    await rateStored(db, d.fwd.id, Rating.Good, ago(3 * DAY));
    await rateStored(db, d.rev.id, Rating.Again, ago(1 * DAY));
    const { h, st } = await statsOf(db, d.deck.id);
    expect(st.total).toBe(6);
    expect(st.studied).toBe(3);
    expect(st.stages.new).toBe(3);
    expect(st.missed).toBe(2);
    expect(new Set(st.lists.missed)).toEqual(new Set([d.c1.id, d.rev.id]));
    // §C4: Missed, most recent Again first: rev (1 day ago), then c1 (2 days ago).
    expect(st.lists.missed).toEqual([d.rev.id, d.c1.id]);
    expect(st.ranges[7]).toEqual({ answers: 3, byButton: [2, 0, 1, 0], cards: 3 });
    expect(new Set(st.lists.new)).toEqual(new Set([d.c2.id, d.c3.id, d.basic.id]));
    // New, in the deck page's order: newest note first (Basic, saved last), blanks in number order.
    expect(st.lists.new).toEqual([d.basic.id, d.c2.id, d.c3.id]);
    expectConsistent(st, h.cards.map((c) => c.id));
    db.close();
  });

  it('T2 history: Undo leaves no trace; removing a blank or turning Both directions off takes its answers', async () => {
    const db = await freshDb();
    const s = await scheduler();
    const d = await siblingsDeck(db);
    await rateStored(db, d.c1.id, Rating.Again, ago(2 * DAY));
    await rateStored(db, d.fwd.id, Rating.Good, ago(3 * DAY));
    await rateStored(db, d.rev.id, Rating.Again, ago(1 * DAY));
    const before = (await statsOf(db, d.deck.id)).st;

    // Good, then Undo (D126): the stats are exactly as before.
    const saved = await rateStored(db, d.basic.id, Rating.Good, ago(1 * H));
    expect((await statsOf(db, d.deck.id)).st.ranges[7].answers).toBe(4);
    expect(await undoRating(db, undoRecordOf(saved))).toBe('undone');
    expect((await statsOf(db, d.deck.id)).st).toEqual(before);

    // Remove blank c1 (its one Again): answers −1, Missed −1, total 5 (R9).
    const front = CLOZE.replace('{{c1::mitochondria}}', 'mitochondria');
    const ask = await saveNoteText(db, s, 'cloze', { front, back: '' }, NOW);
    expect(ask).toEqual({ status: 'confirm', reviews: 1, removed: ['mitochondria'] });
    expect((await saveNoteText(db, s, 'cloze', { front, back: '', removedReviews: 1 }, NOW)).status).toBe('saved');
    let { h, st } = await statsOf(db, d.deck.id);
    expect(st.total).toBe(5);
    expect(st.ranges[90].answers).toBe(before.ranges[90].answers - 1);
    expect(st.missed).toBe(before.missed - 1);
    expectConsistent(st, h.cards.map((c) => c.id));

    // Both directions off: the reverse card's answers go with it.
    expect((await saveNoteText(db, s, 'osmosis', { front: 'Osmosis', back: 'Water moving across a membrane', both: false, reverseReviews: 1 }, NOW)).status).toBe('saved');
    ({ h, st } = await statsOf(db, d.deck.id));
    expect(st.total).toBe(4);
    expect(st.ranges[90]).toEqual({ answers: 1, byButton: [0, 0, 1, 0], cards: 1 });
    expect(st.missed).toBe(0);
    expectConsistent(st, h.cards.map((c) => c.id));
    db.close();
  });

  it('T3 set aside: its answers stay in every answer number, it leaves the stages and Missed; Bring back is identical', async () => {
    const db = await freshDb();
    const d = await siblingsDeck(db);
    await rateStored(db, d.basic.id, Rating.Again, ago(3 * DAY));
    await rateStored(db, d.basic.id, Rating.Good, ago(3 * DAY - 2 * MIN));
    await rateStored(db, d.basic.id, Rating.Again, ago(2 * DAY));
    const before = (await statsOf(db, d.deck.id)).st;
    expect(before.lists.missed).toEqual([d.basic.id]);

    expect(await setAside(db, d.basic.id, ago(1 * DAY))).toBe('saved');
    const { h, st } = await statsOf(db, d.deck.id);
    expect(st.ranges[7].answers).toBe(3);
    expect(st.ranges[7].cards).toBe(1);
    expect(st.setAside).toBe(1);
    expect(st.lists.setAside).toEqual([d.basic.id]);
    for (const s of STAGE_ORDER) expect(st.lists[s]).not.toContain(d.basic.id);
    expect(st.lists.missed).toEqual([]);
    expect(st.lists.studied).not.toContain(d.basic.id);
    expect(st.days).toEqual(before.days);
    expect(st.ranges).toEqual(before.ranges);
    expectConsistent(st, h.cards.map((c) => c.id));

    expect(await bringBack(db, d.basic.id, NOW)).toBe('saved');
    expect((await statsOf(db, d.deck.id)).st).toEqual(before);
    db.close();
  });

  it('T4 partition: every stage, two set aside (one New), Missed (one only 120 days ago): the lists cover the deck once each', () => {
    const card = (id: string, state: State, scheduledDays: number, suspendedAt: Date | null = null) =>
      ({ id, deckId: 'd', noteId: id, slot: 'fwd', state, scheduledDays, suspendedAt, dueAt: NOW, createdAt: ago(100 * DAY) }) as unknown as Card;
    const cards = [
      card('mature', State.Review, 30),
      card('young', State.Review, 5),
      card('learning', State.Learning, 0),
      card('relearning', State.Relearning, 0),
      card('new', State.New, 0),
      card('asideNew', State.New, 0, ago(DAY)),
      card('asideYoung', State.Review, 8, ago(DAY)),
      // Its latest and only answer is Again, 120 days ago: Missed last time (the full history), in no range.
      card('oldMiss', State.Learning, 0),
    ];
    const review = (cardId: string, rating: Grade, at: Date): HistoryReview => ({ cardId, reviewTime: at, rating, lastReviewAt: null });
    const reviews = [
      review('mature', Rating.Good, ago(80 * DAY)),
      review('mature', Rating.Good, ago(40 * DAY)),
      review('young', Rating.Good, ago(20 * DAY)),
      review('learning', Rating.Hard, ago(2 * DAY)),
      review('relearning', Rating.Good, ago(60 * DAY)),
      review('relearning', Rating.Again, ago(5 * DAY)),
      review('asideYoung', Rating.Again, ago(10 * DAY)),
      review('asideYoung', Rating.Easy, ago(6 * DAY)),
      // Older than 90 days: in the full history (Missed), in no range.
      review('young', Rating.Again, ago(120 * DAY)),
      review('oldMiss', Rating.Again, ago(120 * DAY)),
    ];
    const st = deckStats(cards, reviews, NOW);
    for (const s of STAGE_ORDER) expect(st.lists[s]).toEqual(s === 'learning' ? ['learning', 'oldMiss'] : [s]);
    expect(st.lists.setAside).toEqual(['asideNew', 'asideYoung']);
    // Most recent Again first: relearning (5 days ago), then oldMiss (120 days ago).
    expect(st.lists.missed).toEqual(['relearning', 'oldMiss']);
    expect(st.lists.studied).toEqual(['mature', 'young', 'learning', 'relearning', 'oldMiss']);
    expect(st.active).toBe(6);
    // The two 120-day-old answers are in no range and no day: 90 days still 8 answers from 5 cards.
    expect(st.ranges[90].answers).toBe(8);
    expect(st.ranges[90].cards).toBe(5);
    expect(st.days.reduce((a, d) => a + answersIn(d.byButton), 0)).toBe(8);
    // The full history, the 120-day-old answers too ("No answers in these 90 days." rather than "No answers yet.").
    expect(st.everAnswered).toBe(10);
    expect(st.ranges[7]).toEqual({ answers: 3, byButton: [1, 1, 0, 1], cards: 3 });
    expectConsistent(st, cards.map((c) => c.id));
  });

  it('R14 percentages: whole numbers, "<1%" and ">99%", none with no active card', () => {
    expect(shareText(3, 12)).toBe('25%');
    expect(shareText(0, 12)).toBe('0%');
    expect(shareText(12, 12)).toBe('100%');
    expect(shareText(1, 60)).toBe('2%');
    expect(shareText(1, 201)).toBe('<1%');
    expect(shareText(1, 200)).toBe('1%'); // exactly 0.5% rounds up
    expect(shareText(199, 200)).toBe('>99%'); // 99.5% rounds to 100 while another stage has a card
    expect(shareText(399, 400)).toBe('>99%');
    expect(shareText(197, 200)).toBe('99%');
    expect(shareText(1, 8)).toBe('13%'); // 12.5% rounds half up
    expect(shareText(0, 0)).toBeNull();
    expect(shareText(3, 0)).toBeNull();
  });

  it('T5 weeks (UTC): 14 on a Monday, 13 on a Saturday or a Sunday; each day once; the weeks sum to the 90 days', () => {
    process.env.TZ = 'UTC';
    const grades: Grade[] = [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy];
    const run = (iso: string) => {
      const now = new Date(iso);
      const cards = [{ id: 'c', deckId: 'd', noteId: 'c', slot: 'fwd', state: State.Review, scheduledDays: 3, suspendedAt: null } as unknown as Card];
      const reviews: HistoryReview[] = [];
      for (let i = 0; i < 95; i++) reviews.push({ cardId: 'c', reviewTime: new Date(now.getTime() - i * DAY), rating: grades[i % 4], lastReviewAt: null });
      const st = deckStats(cards, reviews, now);
      const weeks = weeksOf(st.days);
      expect(weeks.reduce((n, w) => n + w.days, 0)).toBe(90);
      const keys = weeks.flatMap((w) => Array.from({ length: w.days }, (_, k) => addDaysToKey(w.first, k)));
      expect(keys).toEqual(st.days.map((d) => d.key));
      for (const w of weeks) expect(addDaysToKey(w.first, w.days - 1)).toBe(w.last);
      for (let b = 0; b < 4; b++) expect(weeks.reduce((n, w) => n + w.byButton[b], 0)).toBe(st.ranges[90].byButton[b]);
      expect(weeks.reduce((n, w) => n + answersIn(w.byButton), 0)).toBe(st.ranges[90].answers);
      expect(st.ranges[90].answers).toBe(90);
      return weeks;
    };
    const mon = run('2026-01-05T12:00:00Z');
    expect(mon).toHaveLength(14);
    expect(mon[0]).toMatchObject({ first: '2025-10-08', last: '2025-10-12', days: 5 });
    expect(mon[13]).toMatchObject({ first: '2026-01-05', last: '2026-01-05', days: 1 });
    const sat = run('2026-11-28T12:00:00Z');
    expect(sat).toHaveLength(13);
    expect(sat[0]).toMatchObject({ first: '2026-08-31', last: '2026-09-06', days: 7 });
    expect(sat[12]).toMatchObject({ first: '2026-11-23', last: '2026-11-28', days: 6 });
    const sun = run('2026-11-29T12:00:00Z');
    expect(sun).toHaveLength(13);
    expect(sun[0]).toMatchObject({ first: '2026-09-01', last: '2026-09-06', days: 6 });
    expect(sun[12]).toMatchObject({ first: '2026-11-23', last: '2026-11-29', days: 7 });
  });

  it('T6 weeks across the clocks going forward (London, 2026-03-29): 22:59Z is Sunday, 23:00Z is Monday', () => {
    process.env.TZ = 'Europe/London';
    const now = new Date('2026-03-30T12:00:00Z');
    const cards = [{ id: 'c', deckId: 'd', noteId: 'c', slot: 'fwd', state: State.Review, scheduledDays: 3, suspendedAt: null } as unknown as Card];
    const st = deckStats(
      cards,
      [
        { cardId: 'c', reviewTime: new Date('2026-03-29T22:59:00Z'), rating: Rating.Hard, lastReviewAt: null },
        { cardId: 'c', reviewTime: new Date('2026-03-29T23:00:00Z'), rating: Rating.Easy, lastReviewAt: null },
      ],
      now,
    );
    const weeks = weeksOf(st.days);
    const last = weeks[weeks.length - 1];
    const prev = weeks[weeks.length - 2];
    expect(prev).toMatchObject({ first: '2026-03-23', last: '2026-03-29', days: 7, byButton: [0, 1, 0, 0] });
    expect(last).toMatchObject({ first: '2026-03-30', last: '2026-03-30', days: 1, byButton: [0, 0, 0, 1] });
  });

  it('T7 Due now is the deck page’s number (one shared helper), never a raw dueAt count; still equal with a test', async () => {
    const db = await freshDb();
    const s = await scheduler();
    const deck = await createDeck(db, { name: 'AP Bio unit 4', colour: 'green' }, ago(40 * DAY));
    const { results } = await saveCards(
      db,
      s,
      [
        { id: 'osmosis', deckId: deck.id, front: 'Osmosis', back: 'Water moving across a membrane', both: true },
        { id: 'cloze', deckId: deck.id, front: CLOZE, back: '', cloze: true },
      ],
      ago(30 * DAY),
    );
    const fwd = results[0].cards.find((c) => c.slot === 'fwd')!;
    const rev = results[0].cards.find((c) => c.slot === 'rev')!;
    // The reverse card: a Review card due yesterday. The forward card: Good today, so its note is taken today.
    await rateStored(db, rev.id, Rating.Good, ago(20 * DAY));
    let stored = (await db.cards.get(rev.id))!;
    if (stored.state !== State.Review) await rateStored(db, rev.id, Rating.Good, stored.dueAt);
    await db.cards.update(rev.id, { dueAt: ago(1 * DAY) });
    stored = (await db.cards.get(rev.id))!;
    expect(stored.state).toBe(State.Review);
    await rateStored(db, fwd.id, Rating.Good, ago(1 * H));

    let snap = await loadSnapshot(db, NOW);
    const raw = snap.cards.filter((c) => c.deckId === deck.id && c.dueAt.getTime() <= NOW.getTime()).length;
    expect(raw).toBe(4);
    const helper = deckDue(snap, deck.id, NOW).due;
    expect(helper).toHaveLength(1);
    expect(helper[0].slot).toBe('c1');
    expect(deckRowsOf(snap, NOW).find((r) => r.deck.id === deck.id)!.due).toBe(helper.length);

    await saveTest(db, deck.id, addDaysToKey(localDayKey(NOW), 5));
    snap = await loadSnapshot(db, NOW);
    // The share counts the forward card, first seen today, so today's new-card share is used: 0 due either way.
    const withTest = deckDue(snap, deck.id, NOW).due.length;
    expect(withTest).toBe(0);
    expect(deckRowsOf(snap, NOW).find((r) => r.deck.id === deck.id)!.due).toBe(withTest);

    // A second deck, nothing reviewed today, a test 5 days out: the share lets some new cards in, a resting blank
    // or a held-back card doesn't count, and the helper still equals the deck rows.
    const chem = await createDeck(db, { name: 'Chemistry', colour: 'blue' }, ago(40 * DAY));
    await saveCards(
      db,
      s,
      [
        { id: 'chem-cloze', deckId: chem.id, front: CLOZE, back: '', cloze: true },
        { id: 'mole', deckId: chem.id, front: 'Mole', back: '6.02 × 10²³ particles' },
        { id: 'molar', deckId: chem.id, front: 'Molar mass', back: 'The mass of one mole' },
      ],
      ago(30 * DAY),
    );
    await saveTest(db, chem.id, addDaysToKey(localDayKey(NOW), 5));
    snap = await loadSnapshot(db, NOW);
    const chemRaw = snap.cards.filter((c) => c.deckId === chem.id && c.dueAt.getTime() <= NOW.getTime()).length;
    const chemDue = deckDue(snap, chem.id, NOW).due.length;
    expect(chemRaw).toBe(5);
    expect(chemDue).toBe(1);
    expect(deckRowsOf(snap, NOW).find((r) => r.deck.id === chem.id)!.due).toBe(chemDue);
    db.close();
  });
});

describe('R-D2 Stats words (copy.ts)', () => {
  it('week ranges name their counted days; a short week says how many; the summary and the list line', async () => {
    const { answersSummary, listCount, weekRange, weekReadout, weekRow, weekRowPieces, dayRowPieces, dayReadoutLine, lineText, weekName, daysOf, groupOfSlug } = await import('../src/stats/copy');
    const { niceTop } = await import('../src/stats/AnswersChart');
    const w = (first: string, last: string, days: number) => ({ first, last, days, byButton: [0, 0, 0, 0] as [number, number, number, number] });
    expect(weekRange(w('2025-10-08', '2025-10-12', 5))).toBe('Oct 8 to 12 (5 days)');
    expect(weekRange(w('2026-10-26', '2026-11-01', 7))).toBe('Oct 26 to Nov 1');
    expect(weekReadout(w('2026-11-23', '2026-11-28', 6), true)).toBe('This week so far, Nov 23 to 28');
    expect(weekRow(w('2026-11-23', '2026-11-28', 6), true)).toBe('This week (so far), Nov 23 to 28');
    expect(weekRow(w('2025-10-08', '2025-10-12', 5), false)).toBe('Oct 8 to 12 (5 days)');
    // LS-21C: a past short week's readout says its days too.
    expect(weekReadout(w('2025-10-08', '2025-10-12', 5), false)).toBe('Oct 8 to 12 (5 days)');
    // D161(1): where a line may break (between pieces, never inside one); joined, the pieces are the strings above.
    expect(weekRowPieces(w('2025-10-08', '2025-10-12', 5), false)).toEqual(['Oct 8', 'to 12', '(5 days)']);
    expect(weekRowPieces(w('2026-08-31', '2026-09-06', 7), false)).toEqual(['Aug 31', 'to Sep 6']);
    expect(weekRowPieces(w('2026-11-23', '2026-11-28', 6), true)).toEqual(['This', 'week', '(so far),', 'Nov 23', 'to 28']);
    expect(weekRowPieces(w('2026-11-09', '2026-11-09', 1), true)).toEqual(['This', 'week', '(so far),', 'Nov 9']);
    expect([dayRowPieces('2026-11-25', '2026-11-28'), dayRowPieces('2026-11-28', '2026-11-28')]).toEqual([['Wed,', 'Nov 25'], ['Today', '(so far)']]);
    expect([dayReadoutLine('2026-11-25', '2026-11-28'), dayReadoutLine('2026-11-28', '2026-11-28')].map(lineText)).toEqual(['Wed, Nov 25', 'Today so far']);
    expect(weekName(w('2026-11-16', '2026-11-22', 7), false)).toBe('Week of November 16');
    expect(answersSummary({ answers: 41, byButton: [6, 2, 30, 3], cards: 9 }, 7, true)).toBe('41 answers from 9 different cards in the last 7 days.');
    expect(answersSummary({ answers: 1, byButton: [1, 0, 0, 0], cards: 1 }, 30, true)).toBe('1 answer from 1 card in the last 30 days.');
    expect(answersSummary({ answers: 0, byButton: [0, 0, 0, 0], cards: 0 }, 90, true)).toBe('No answers in the last 90 days.');
    expect(answersSummary({ answers: 0, byButton: [0, 0, 0, 0], cards: 0 }, 7, false)).toBe('No answers yet.');
    expect(listCount(3, 'AP Bio unit 4')).toBe('3 cards in AP Bio unit 4.');
    expect(listCount(1, 'Photosynthesis, the Krebs cycle.')).toBe('1 card in Photosynthesis, the Krebs cycle.');
    expect([daysOf('30'), daysOf('90'), daysOf(null), daysOf('14')]).toEqual([30, 90, 7, 7]);
    expect([groupOfSlug('set-aside'), groupOfSlug('due'), groupOfSlug('setAside'), groupOfSlug(undefined)]).toEqual(['setAside', 'due', null, null]);
    expect([1, 2, 3, 7, 10, 12, 50, 51, 400].map(niceTop)).toEqual([1, 2, 5, 10, 10, 20, 50, 100, 500]);
  });

  it('R13 under the table names this device’s time zone, not a phone’s (D49: laptops too)', async () => {
    const { TZ_LINE } = await import('../src/stats/copy');
    expect(TZ_LINE).toBe(
      "Days follow this device's current time zone and start at midnight; weeks start on Monday. If you change time zone, past answers are regrouped in the new one, so one near midnight can move to the day before or after.",
    );
  });
});
