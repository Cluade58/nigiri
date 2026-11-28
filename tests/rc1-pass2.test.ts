// R-C1 pass 2 (D143): the edit sheet's Both directions save (CR-19G F1), the plan line on test day and the
// day before (CR-19G F2, LS-19F F1, D143(4)), Done's Next for resting new cards (LS-19F F2), and LS-19F's H1:
// ten Reverse notes with a test in 5 days, Good-only sessions every day to the test. Vitest, fake-indexeddb,
// the real pinned ts-fsrs; T0 = 2026-11-09T15:00Z (10:00 on Monday in New York).
import { afterEach, describe, expect, it } from 'vitest';
import { Rating } from 'ts-fsrs';
import { createDb, type Card, type NigiriDb } from '../src/lib/db';
import { heldBackDueTomorrow, nextDueLine } from '../src/lib/doneSummary';
import { faceOf } from '../src/lib/notes';
import { activeCards, computeDue, pickNext } from '../src/lib/queue';
import { saveCards, saveNoteText, saveRating, snapshotOf } from '../src/lib/saves';
import { newCardFields, reviewCard } from '../src/lib/scheduler';
import { loadSnapshot, notesTodayOf, type Snapshot } from '../src/lib/snapshot';
import { planLine } from '../src/lib/testCopy';
import { addDaysToKey, localDayKey } from '../src/lib/time';
import { DAY, MIN, SEC, T0, at, putDeck, scheduler } from './helpers';

const open: NigiriDb[] = [];
afterEach(() => {
  while (open.length) open.pop()!.close();
});
let n = 0;
async function fresh(): Promise<NigiriDb> {
  const db = createDb(`nigiri-rc1p2-${Date.now()}-${n++}`);
  await db.open();
  open.push(db);
  return db;
}

const dueOf = (snap: Snapshot, now: Date) =>
  computeDue({ cards: activeCards(snap.cards), tests: snap.tests, firstReviewAt: snap.firstReviewAt, notesToday: notesTodayOf(snap, now), now });

describe('CR-19G F1: the edit sheet sends Both directions only when the box changed', () => {
  it('a text save with the box unchanged (both undefined) keeps a reverse card another tab added in between', async () => {
    const s = await scheduler();
    const db = await fresh();
    const deck = await putDeck(db);
    await saveCards(db, s, [{ id: 'f', deckId: deck.id, front: 'Mitosis', back: 'Cell division' }], T0);
    // Tab B ticks Both directions and saves while tab A's sheet (opened with no reverse card) is open.
    await saveNoteText(db, s, 'f', { front: 'Mitosis', back: 'Cell division', both: true }, at(MIN));
    const rev = (await db.cards.where('noteId').equals('f').toArray()).find((c) => c.slot === 'rev')!;
    // Tab A saves its text; its box is as it opened (off), so the sheet sends no `both`.
    const res = await saveNoteText(db, s, 'f', { front: 'Mitosis', back: 'Division into two identical cells' }, at(2 * MIN));
    expect(res.status).toBe('saved');
    expect(await db.cards.get(rev.id)).toEqual(rev);
    expect((await db.notes.get('f'))!).toMatchObject({ kind: 'reverse', back: 'Division into two identical cells' });
  });

  it('turning it off with no reviews seen: a rating in between makes the save ask with the new count, writing nothing; then the count it showed lets it delete', async () => {
    const s = await scheduler();
    const db = await fresh();
    const deck = await putDeck(db);
    await saveCards(db, s, [{ id: 'f', deckId: deck.id, front: 'Osmosis', back: 'Water moving', both: true }], T0);
    const rev = (await db.cards.where('noteId').equals('f').toArray()).find((c) => c.slot === 'rev')!;
    // The sheet opened with the reverse card at 0 reviews; another tab rates it before Save changes.
    await saveRating(db, s, snapshotOf(rev), Rating.Good, at(DAY));
    const before = JSON.stringify([await db.notes.toArray(), await db.cards.toArray(), await db.reviews.toArray()]);
    const asked = await saveNoteText(db, s, 'f', { front: 'Osmosis (edited)', back: 'Water moving', both: false, reverseReviews: 0 }, at(DAY + MIN));
    expect(asked).toEqual({ status: 'confirm', reviews: 1 });
    expect(JSON.stringify([await db.notes.toArray(), await db.cards.toArray(), await db.reviews.toArray()])).toBe(before);
    // The confirm showed 1; rated again meanwhile, it asks again with 2.
    const rated = (await db.cards.get(rev.id))!;
    await saveRating(db, s, snapshotOf(rated), Rating.Good, at(8 * DAY));
    expect(await saveNoteText(db, s, 'f', { front: 'Osmosis', back: 'Water moving', both: false, reverseReviews: 1 }, at(8 * DAY + MIN))).toEqual({ status: 'confirm', reviews: 2 });
    expect(await db.cards.get(rev.id)).toBeDefined();
    // Delete reverse card on the confirm that showed 2: the reverse card and its 2 reviews go.
    const done = await saveNoteText(db, s, 'f', { front: 'Osmosis', back: 'Water moving', both: false, reverseReviews: 2 }, at(8 * DAY + 2 * MIN));
    expect(done.status).toBe('saved');
    expect(await db.cards.get(rev.id)).toBeUndefined();
    expect(await db.reviews.count()).toBe(0);
    // A reverse card with no reviews still goes without asking.
    await saveNoteText(db, s, 'f', { front: 'Osmosis', back: 'Water moving', both: true }, at(9 * DAY));
    expect((await saveNoteText(db, s, 'f', { front: 'Osmosis', back: 'Water moving', both: false, reverseReviews: 0 }, at(9 * DAY + MIN))).status).toBe('saved');
    expect(await db.cards.count()).toBe(1);
  });
});

describe('D143(4): the plan line with one day left', () => {
  const TEST_TOMORROW = '2026-11-10';
  const TEST_TODAY = '2026-11-09';
  it('the day before the test: "3 today, 2 tomorrow", or "all tomorrow" when none show today', () => {
    expect(planLine({ unseen: 5, shown: 3, daysLeft: 1 }, TEST_TOMORROW, T0)).toBe('5 not studied yet: 3 today, 2 tomorrow');
    expect(planLine({ unseen: 2, shown: 0, daysLeft: 1 }, TEST_TOMORROW, T0)).toBe('2 not studied yet, all tomorrow');
  });
  it('on test day: "3 today, 2 after the test", or "all after the test"', () => {
    expect(planLine({ unseen: 5, shown: 3, daysLeft: 1 }, TEST_TODAY, T0)).toBe('5 not studied yet: 3 today, 2 after the test');
    expect(planLine({ unseen: 2, shown: 0, daysLeft: 1 }, TEST_TODAY, T0)).toBe('2 not studied yet, all after the test');
  });
  it('unchanged: everything shown today, and 2 days left', () => {
    expect(planLine({ unseen: 5, shown: 5, daysLeft: 1 }, TEST_TOMORROW, T0)).toBe('5 not studied yet, all due today');
    expect(planLine({ unseen: 5, shown: 7, daysLeft: 1 }, TEST_TODAY, T0)).toBe('5 not studied yet, all due today');
    expect(planLine({ unseen: 10, shown: 5, daysLeft: 2 }, '2026-11-11', T0)).toBe('10 not studied yet: 5 today, all by tomorrow');
    expect(planLine({ unseen: 10, shown: 0, daysLeft: 2 }, '2026-11-11', T0)).toBe('10 not studied yet: none left today, all by tomorrow');
  });
  it('H1 retired (R-C3, D153, §11.8): no card rests past the share, so "all by" is named again', () => {
    expect(planLine({ unseen: 20, shown: 4, daysLeft: 5 }, '2026-11-14', T0)).toBe('20 not studied yet: 4 today, all by Friday');
    expect(planLine({ unseen: 8, shown: 0, daysLeft: 4 }, '2026-11-13', T0)).toBe('8 not studied yet: none left today, all by Thursday');
    expect(planLine({ unseen: 10, shown: 2, daysLeft: 5 }, '2026-11-14', T0)).toBe('10 not studied yet: 2 today, all by Friday');
  });

  it('through the real share: a Reverse deck the day before and on test day', async () => {
    const s = await scheduler();
    const db = await fresh();
    const deck = await putDeck(db);
    // 3 Both directions notes and 2 basic ones, all new: 8 cards. R-C3 (D153): with one day left the share is all 8,
    // and the 3 reverse cards take the slots the forward cards leave: everything is due, so the after-test lines are gone.
    await saveCards(
      db,
      s,
      [
        { id: 'a', deckId: deck.id, front: 'A', back: 'a', both: true },
        { id: 'b', deckId: deck.id, front: 'B', back: 'b', both: true },
        { id: 'c', deckId: deck.id, front: 'C', back: 'c', both: true },
        { id: 'd', deckId: deck.id, front: 'D', back: 'd' },
        { id: 'e', deckId: deck.id, front: 'E', back: 'e' },
      ],
      at(-MIN),
    );
    for (const date of [addDaysToKey(localDayKey(T0), 1), localDayKey(T0)]) {
      await db.tests.put({ deckId: deck.id, date });
      const snap = await loadSnapshot(db, T0);
      const share = dueOf(snap, T0).shares.get(deck.id)!;
      expect([share.unseen, share.shown, share.daysLeft, share.filled.size]).toEqual([8, 8, 1, 3]);
      expect(planLine(share, date, T0)).toBe('8 not studied yet, all due today');
      expect(dueOf(snap, T0).due).toHaveLength(8);
    }
  });
});

describe('LS-19F F2: Done’s Next counts a resting new card through tomorrow’s share', () => {
  it('Both directions turned on for a reviewed card whose forward card is due, in a test deck with held-back cards: "Next: 3 cards tomorrow."', async () => {
    const s = await scheduler();
    const db = await fresh();
    const deck = await putDeck(db);
    // A: a basic card studied once, timed (Good on a new card always waits the same) to be due an hour ago.
    const probe = newCardFields(s, 'probe', at(-30 * DAY));
    const wait = reviewCard(s, probe, Rating.Good, at(-30 * DAY)).card.dueAt.getTime() - at(-30 * DAY).getTime();
    await saveCards(db, s, [{ id: 'A', deckId: deck.id, front: 'A', back: 'a' }], at(-40 * DAY));
    await saveRating(db, s, snapshotOf((await db.cards.get('A'))!), Rating.Good, new Date(T0.getTime() - 60 * MIN - wait));
    // N1–N12: new cards written yesterday; the test in 5 days.
    await saveCards(db, s, Array.from({ length: 12 }, (_, i) => ({ id: `N${i + 1}`, deckId: deck.id, front: `N${i + 1}`, back: 'x' })), at(-DAY));
    await db.tests.put({ deckId: deck.id, date: addDaysToKey(localDayKey(T0), 5) });
    // Today, A gets its reverse card: New, made now, last in writing order.
    await saveNoteText(db, s, 'A', { front: 'A', back: 'a', both: true }, T0);
    const revId = (await db.cards.where('noteId').equals('A').toArray()).find((c) => c.slot === 'rev')!.id;
    let snap = await loadSnapshot(db, T0);
    const start = dueOf(snap, T0);
    // 13 unseen ÷ 5 days = 3 new today; A takes its note, and N1–N3 use the share, so (D153) the reverse card is held
    // back with N4–N12 (no slot is left for it).
    expect(start.due.map((c) => c.id)).toEqual(['A', 'N1', 'N2', 'N3']);
    expect([...start.resting]).toEqual([]);
    expect(start.heldBack.size).toBe(10);
    expect(start.heldBack.has(revId)).toBe(true);
    // Good on all four, then Done.
    let now = T0;
    for (const c of start.due) {
      await saveRating(db, s, snapshotOf((await db.cards.get(c.id))!), Rating.Good, now);
      now = new Date(now.getTime() + 10 * SEC);
    }
    snap = await loadSnapshot(db, now);
    const cards = activeCards(snap.cards);
    const coming = heldBackDueTomorrow(cards, snap.tests, snap.firstReviewAt, notesTodayOf(snap, now), now);
    // Tomorrow: 10 unseen ÷ 4 days = 3: N4, N5, N6. The reverse card is 10th in writing order, so it waits.
    expect([...coming].sort()).toEqual(['N4', 'N5', 'N6']);
    expect(nextDueLine(cards, now, coming)).toBe('Next: 3 cards tomorrow.');
  });

  it('a resting studied card still counts for tomorrow, whatever the share', async () => {
    const s = await scheduler();
    const db = await fresh();
    const deck = await putDeck(db);
    await saveCards(db, s, [{ id: 'n1', deckId: deck.id, front: 'F1', back: 'R1', both: true }], at(-20 * DAY));
    const [fwd, rev] = (await db.cards.where('noteId').equals('n1').toArray()).sort((a, b) => (a.slot === 'fwd' ? -1 : b.slot === 'fwd' ? 1 : 0));
    const probe = newCardFields(s, 'probe', at(-30 * DAY));
    const wait = reviewCard(s, probe, Rating.Good, at(-30 * DAY)).card.dueAt.getTime() - at(-30 * DAY).getTime();
    await saveRating(db, s, snapshotOf(fwd), Rating.Good, new Date(at(-2 * DAY).getTime() - wait));
    await saveRating(db, s, snapshotOf(rev), Rating.Good, new Date(at(-DAY).getTime() - wait));
    await saveCards(db, s, Array.from({ length: 10 }, (_, i) => ({ id: `N${i}`, deckId: deck.id, front: `N${i}`, back: 'x' })), at(-DAY));
    await db.tests.put({ deckId: deck.id, date: addDaysToKey(localDayKey(T0), 5) });
    let snap = await loadSnapshot(db, T0);
    await saveRating(db, s, snapshotOf(snap.cards.find((c) => c.id === fwd.id)!), Rating.Good, T0);
    const now = at(MIN);
    snap = await loadSnapshot(db, now);
    const cards = activeCards(snap.cards);
    const coming = heldBackDueTomorrow(cards, snap.tests, snap.firstReviewAt, notesTodayOf(snap, now), now);
    expect(coming.has(rev.id)).toBe(true);
  });
});

describe('LS-19F H1: ten Reverse notes, a test in 5 days, Good-only sessions every day', () => {
  /** Runs each day's session (Good on every card until Done) from T0 to the test day. */
  async function run(both: boolean, count: number) {
    const s = await scheduler();
    const db = await fresh();
    const deck = await putDeck(db);
    await saveCards(db, s, Array.from({ length: count }, (_, i) => ({ id: `n${i + 1}`, deckId: deck.id, front: `F${i + 1}`, back: `R${i + 1}`, both })), at(-60 * MIN));
    const testDate = addDaysToKey(localDayKey(T0), 5);
    await db.tests.put({ deckId: deck.id, date: testDate });
    const firstDay = new Map<string, number>();
    const lines: (string | null)[] = [];
    for (let day = 0; day <= 5; day++) {
      let now = at(day * DAY);
      let snap = await loadSnapshot(db, now);
      lines.push(planLine(dueOf(snap, now).shares.get(deck.id) ?? null, testDate, now));
      for (let i = 0; i < 100; i++) {
        snap = await loadSnapshot(db, now);
        const pick = pickNext(dueOf(snap, now).due, activeCards(snap.cards), new Set(), now);
        if (pick.kind !== 'card') break;
        const name = faceOf(snap.notesById.get(pick.card.noteId)!, pick.card.slot).prompt;
        if (!firstDay.has(name)) firstDay.set(name, day);
        await saveRating(db, s, snapshotOf(pick.card as Card), Rating.Good, now);
        now = new Date(now.getTime() + 10 * SEC);
      }
    }
    return { firstDay, lines };
  }

  it('each card’s first day, and what the plan line said: no day it can’t keep', async () => {
    const { firstDay, lines } = await run(true, 10);
    // Observed: 4 new cards a day; each reverse card the day after its forward card; R9 and R10 on test day.
    const byDay = [0, 1, 2, 3, 4, 5].map((d) => [...firstDay].filter(([, v]) => v === d).map(([k]) => k));
    // R-C3 (D153): the day before the test, the share is all 4 left, and R9 and R10 take the slots F9 and F10 leave
    // (after them in the queue): every card is in by the day before, as the line promises (D28).
    expect(byDay).toEqual([
      ['F1', 'F2', 'F3', 'F4'],
      ['R1', 'R2', 'R3', 'R4'],
      ['F5', 'F6', 'F7', 'F8'],
      ['R5', 'R6', 'R7', 'R8'],
      ['F9', 'F10', 'R9', 'R10'],
      [],
    ]);
    // Before D143 the line said "all by Friday" and R9 and R10 first showed on test day; D143 then named no day. With
    // D153 the day is named again and kept.
    expect(lines).toEqual([
      '20 not studied yet: 4 today, all by Friday',
      '16 not studied yet: 4 today, all by Friday',
      '12 not studied yet: 4 today, all by Friday',
      '8 not studied yet: 4 today, all by tomorrow',
      '4 not studied yet, all due today',
      null,
    ]);
  });

  it('the same pace with 20 basic cards: "all by Friday" still shows, and holds', async () => {
    const { firstDay, lines } = await run(false, 20);
    expect(lines[0]).toBe('20 not studied yet: 4 today, all by Friday');
    expect(Math.max(...firstDay.values())).toBe(4);
    expect(firstDay.size).toBe(20);
  });
});
