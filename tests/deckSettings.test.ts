// v3 revision 1, Part A (D119-D124; LS-6's test list): deleting and renaming a deck, editing a card's
// text (also during a review), the last-export record, and the startup onboarding flag. Fake IndexedDB,
// the real pinned scheduler and a fixed clock (T0 = Monday 9 November 2026, 10:00 in New York).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Rating } from 'ts-fsrs';
import { checkBackup, exportBackupText, readAll } from '../src/lib/backup';
import type { NigiriDb } from '../src/lib/db';
import { LAST_EXPORT_KEY, exportToFile, lastExportLine, readLastExport } from '../src/lib/exportFile';
import { ONBOARDED_KEY, markOnboardedIfDecks, readOnboarded } from '../src/lib/onboarding';
import { cardsPerDay, lastDays, streakOf, totalsOf } from '../src/lib/progress';
import {
  EmptyDeckNameError,
  addCard,
  createDeck,
  deleteDeck,
  deleteNote,
  readDeckDeleteFacts,
  saveDeckSettings,
  saveRating,
  saveTest,
  snapshotOf,
} from '../src/lib/saves';
import { pickSched, previewDue } from '../src/lib/scheduler';
import { loadSnapshot, loadXp } from '../src/lib/snapshot';
import { startOfLocalDay } from '../src/lib/time';
import { DAY, MIN, SEC, T0, at, freshDb, saveText, scheduler, textOf } from './helpers';

let db: NigiriDb;
/** A second database some tests build, closed after each test. */
let fresh: NigiriDb | null = null;

/** A small localStorage for Node (the last-export record and the onboarding flag live there). */
function fakeLocalStorage() {
  const m = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
  return m;
}

beforeEach(async () => {
  db = await freshDb();
});
afterEach(() => {
  db.close();
  fresh?.close();
  fresh = null;
  delete (globalThis as { localStorage?: unknown }).localStorage;
});

/**
 * Deck A (3 cards, 4 reviews on two days, a test) and deck B (2 cards, 2 reviews), as in QA's A-2.
 * B is written first and only through `d`, so the same B can be written to a second database.
 */
async function fillB(d: NigiriDb) {
  const s = await scheduler();
  const b = await createDeck(d, { name: 'US History unit 2', colour: 'purple' }, T0);
  const b1 = (await addCard(d, s, { deckId: b.id, front: 'Erie Canal', back: '1825' }, at(SEC))).card;
  const b2 = (await addCard(d, s, { deckId: b.id, front: 'Monroe Doctrine', back: '1823' }, at(2 * SEC))).card;
  await saveRating(d, s, snapshotOf(b1), Rating.Good, at(10 * MIN));
  await saveRating(d, s, snapshotOf(b2), Rating.Easy, at(1 * DAY + 10 * MIN));
  return b;
}

async function fillA(d: NigiriDb) {
  const s = await scheduler();
  const a = await createDeck(d, { name: 'AP Bio unit 4', colour: 'green' }, at(3 * SEC));
  const cards = [];
  for (const [i, [front, back]] of [
    ['Osmosis', 'Water through a membrane'],
    ['Glycolysis', 'In the cytoplasm'],
    ['Cristae', 'Folds of the inner membrane'],
  ].entries()) {
    cards.push((await addCard(d, s, { deckId: a.id, front, back }, at(4 * SEC + i * SEC))).card);
  }
  await saveRating(d, s, snapshotOf(cards[0]), Rating.Again, at(20 * MIN));
  const again = (await d.cards.get(cards[0].id))!;
  await saveRating(d, s, snapshotOf(again), Rating.Good, at(22 * MIN));
  await saveRating(d, s, snapshotOf(cards[1]), Rating.Good, at(1 * DAY + 20 * MIN));
  await saveRating(d, s, snapshotOf(cards[2]), Rating.Hard, at(1 * DAY + 21 * MIN));
  await saveTest(d, a.id, '2026-11-20');
  return { a, cards };
}

const idsOf = (rows: readonly { id: string }[]) => rows.map((r) => r.id);

describe('deleteDeck (v3 A2)', () => {
  it('removes the deck, its cards, their reviews and its test in one go, and leaves the other deck alone', async () => {
    const b = await fillB(db);
    const { a, cards } = await fillA(db);
    const before = await readAll(db);
    expect(before.reviews.filter((r) => r.deckId === a.id)).toHaveLength(4);

    expect(await deleteDeck(db, a.id)).toBe('deleted');
    const after = await readAll(db);
    const aCardIds = new Set(idsOf(cards));
    expect(after.decks.map((d) => d.id)).toEqual([b.id]);
    expect(after.cards.some((c) => c.deckId === a.id || aCardIds.has(c.id))).toBe(false);
    expect(after.reviews.some((r) => r.deckId === a.id || aCardIds.has(r.cardId))).toBe(false);
    expect(after.tests.some((t) => t.deckId === a.id)).toBe(false);
    // B's records are untouched, record for record.
    expect(after.cards).toEqual(before.cards.filter((c) => c.deckId === b.id));
    expect(after.reviews).toEqual(before.reviews.filter((r) => r.deckId === b.id));
    // The export afterwards passes Restore's check.
    const checked = checkBackup(await exportBackupText(db, at(2 * DAY)));
    expect(checked.ok).toBe(true);
  });

  it("leaves XP, the streak, the totals and the last seven days equal to a database that only ever had the other deck", async () => {
    await fillB(db);
    const { a } = await fillA(db);
    const now = at(2 * DAY);
    const xpWithA = (await loadXp(db)).xp;
    await deleteDeck(db, a.id);

    // LS-7 T1: the comparison is with a database built from scratch with B only, through the same saves
    // (its own ids), never with a copy of `db`, so a number the delete left wrong would show.
    fresh = await freshDb();
    await fillB(fresh);
    const after = await readAll(db);
    const onlyB = await readAll(fresh);
    const strip = (x: Awaited<ReturnType<typeof readAll>>) => ({
      cards: x.cards
        .map(({ noteId, state, reps, stability, difficulty, dueAt }) => {
          const n = x.notes.find((m) => m.id === noteId)!;
          return { front: n.front, back: n.back, state, reps, stability, difficulty, dueAt };
        })
        .sort((p, q) => p.front.localeCompare(q.front)),
      reviews: x.reviews.map(({ rating, reviewTime }) => ({ rating, reviewTime })).sort((p, q) => p.reviewTime.getTime() - q.reviewTime.getTime()),
    });
    expect(strip(after)).toEqual(strip(onlyB));

    // Every number counted from the history matches (plain numbers, no ids in them).
    const mine = await loadXp(db);
    const theirs = await loadXp(fresh);
    expect(mine.xp).toEqual(theirs.xp);
    expect(mine.xp.total).toBeGreaterThan(0);
    expect(mine.xp).not.toEqual(xpWithA); // A's history counted before, so the comparison can fail
    const days = cardsPerDay(mine.reviews);
    const daysB = cardsPerDay(theirs.reviews);
    expect(streakOf(days, now)).toEqual(streakOf(daysB, now));
    expect(totalsOf(days, after.cards)).toEqual(totalsOf(daysB, onlyB.cards));
    expect(lastDays(days, now, 7)).toEqual(lastDays(daysB, now, 7));
    // The snapshot's counts, ids stripped.
    const s1 = await loadSnapshot(db, now);
    const s2 = await loadSnapshot(fresh, now);
    const counts = (s: Awaited<ReturnType<typeof loadSnapshot>>) => ({
      decks: s.decks.map((d) => d.name),
      cards: s.cards.length,
      recent: s.recentReviews.map((r) => r.reviewTime.getTime()).sort((p, q) => p - q),
      firstToday: s.firstReviewAt.size,
      tests: s.tests.size,
    });
    expect(counts(s1)).toEqual(counts(s2));
  });

  it('changes nothing when something inside the transaction throws', async () => {
    await fillB(db);
    const { a } = await fillA(db);
    const before = await readAll(db);
    // The last step (the deck itself) fails: the reviews, cards and test already deleted come back.
    const table = db.decks as unknown as { delete: (key: string) => Promise<void> };
    const real = table.delete.bind(db.decks);
    table.delete = () => Promise.reject(new Error('storage failed'));
    await expect(deleteDeck(db, a.id)).rejects.toThrow('storage failed');
    table.delete = real;
    expect(await readAll(db)).toEqual(before);
  });

  it('is a no-op for a deck that is already gone', async () => {
    await fillB(db);
    const before = await readAll(db);
    expect(await deleteDeck(db, 'no-such-deck')).toBe('missing');
    expect(await readAll(db)).toEqual(before);
    const { a } = await fillA(db);
    expect(await deleteDeck(db, a.id)).toBe('deleted');
    expect(await deleteDeck(db, a.id)).toBe('missing');
  });

  it('deletes a card added a moment earlier, because the card ids are read inside the transaction', async () => {
    const s = await scheduler();
    const { a } = await fillA(db);
    const facts = await readDeckDeleteFacts(db, a.id);
    expect(facts).toEqual({ name: 'AP Bio unit 4', cards: 3, testDate: '2026-11-20' });
    await addCard(db, s, { deckId: a.id, front: 'NADH', back: 'Carries electrons' }, at(2 * DAY));
    await deleteDeck(db, a.id);
    expect(await db.cards.count()).toBe(0);
    expect(await readDeckDeleteFacts(db, a.id)).toBeNull();
  });

  it('races a rating both ways and never leaves a review behind', async () => {
    const s = await scheduler();
    // Rating first, then the delete: the new review goes with its card.
    let { a, cards } = await fillA(db);
    const first = await saveRating(db, s, snapshotOf((await db.cards.get(cards[1].id))!), Rating.Good, at(6 * DAY));
    // LS-7 T3: the rating really saved (fillA's 4 reviews plus this one) before the delete runs.
    expect(first.status).toBe('saved');
    expect(await db.reviews.count()).toBe(5);
    await deleteDeck(db, a.id);
    expect(await db.reviews.count()).toBe(0);

    // The delete first, then a rating from a tab that still shows the card: stale, nothing written.
    ({ a, cards } = await fillA(db));
    const shown = snapshotOf((await db.cards.get(cards[2].id))!);
    await deleteDeck(db, a.id);
    expect(await saveRating(db, s, shown, Rating.Good, at(6 * DAY))).toEqual({ status: 'stale' });
    expect(await db.reviews.count()).toBe(0);

    // Both at once: whichever runs first, the deck and every review of it are gone.
    ({ a, cards } = await fillA(db));
    const snap = snapshotOf((await db.cards.get(cards[1].id))!);
    const [rating, deleted] = await Promise.all([saveRating(db, s, snap, Rating.Easy, at(6 * DAY)), deleteDeck(db, a.id)]);
    expect(deleted).toBe('deleted');
    expect(['saved', 'stale']).toContain(rating.status);
    expect(await db.reviews.count()).toBe(0);
    expect(await db.cards.count()).toBe(0);
  });

  it('can raise XP: a neglected card in the deleted deck no longer blocks the daily bonus (LS-6)', async () => {
    const s = await scheduler();
    const b = await createDeck(db, { name: 'US History unit 2', colour: 'purple' }, T0);
    const a = await createDeck(db, { name: 'AP Bio unit 4', colour: 'green' }, T0);
    const b1 = (await addCard(db, s, { deckId: b.id, front: 'Erie Canal', back: '1825' }, at(SEC))).card;
    const a1 = (await addCard(db, s, { deckId: a.id, front: 'Osmosis', back: 'Water' }, at(2 * SEC))).card;
    await saveRating(db, s, snapshotOf(a1), Rating.Good, at(10 * MIN));
    await saveRating(db, s, snapshotOf(b1), Rating.Good, at(11 * MIN));
    // LS-7 T4: A's card is really waiting by the first of B's review days, so it does block the bonus
    // there (otherwise "the bonus goes up" could pass with nothing to unblock).
    expect((await db.cards.get(a1.id))!.dueAt.getTime()).toBeLessThanOrEqual(at(6 * DAY).getTime());
    // A's card comes due after about 4.8 days and is never reviewed again; B's is reviewed on days 6, 7 and 8.
    for (const day of [6, 7, 8]) {
      const card = (await db.cards.get(b1.id))!;
      await saveRating(db, s, snapshotOf(card), Rating.Good, at(day * DAY + 5 * MIN));
    }
    const before = (await loadXp(db)).xp;
    await deleteDeck(db, a.id);
    const after = (await loadXp(db)).xp;
    expect(after.bonus).toBeGreaterThan(before.bonus);
    expect(after.total).toBeGreaterThan(before.total);
  });
});

describe('saveDeckSettings (v3 A1)', () => {
  it('changes only the name and colour: cards, reviews, tests and XP stay exactly as they were', async () => {
    await fillB(db);
    const { a } = await fillA(db);
    const before = await readAll(db);
    const xpBefore = (await loadXp(db)).xp;
    const long = 'Advanced Placement Biology, unit 4: cellular respiration and photosynthesis!!';
    expect(await saveDeckSettings(db, a.id, { name: `  ${long}  `, colour: 'purple' })).toBe('saved');
    const after = await readAll(db);
    expect(after.cards).toEqual(before.cards);
    expect(after.reviews).toEqual(before.reviews);
    expect(after.tests).toEqual(before.tests);
    expect(after.settings).toEqual(before.settings);
    expect((await loadXp(db)).xp).toEqual(xpBefore);
    const deck = after.decks.find((d) => d.id === a.id)!;
    expect(deck).toEqual({ ...before.decks.find((d) => d.id === a.id), name: long, colour: 'purple' });
  });

  it('saves nothing without a name, and never brings back a deck deleted meanwhile', async () => {
    const { a } = await fillA(db);
    await expect(saveDeckSettings(db, a.id, { name: '   ', colour: 'blue' })).rejects.toBeInstanceOf(EmptyDeckNameError);
    expect((await db.decks.get(a.id))!.name).toBe('AP Bio unit 4');
    await deleteDeck(db, a.id);
    expect(await saveDeckSettings(db, a.id, { name: 'Back again?', colour: 'blue' })).toBe('missing');
    expect(await db.decks.count()).toBe(0);
  });
});

describe('editing a card during a review (v3 A4)', () => {
  it('saves the text only: no review, and the schedule and the return times are unchanged', async () => {
    const s = await scheduler();
    const { cards } = await fillA(db);
    const card = (await db.cards.get(cards[1].id))!;
    const reviews = await db.reviews.count();
    const when = at(6 * DAY);
    const preview = previewDue(s, card, when);
    expect(await saveText(db, card.id, { front: 'Where does glycolysis happen? ', back: ' In the cytoplasm' })).toBe('saved');
    const edited = (await db.cards.get(card.id))!;
    expect(await db.reviews.count()).toBe(reviews);
    expect(pickSched(edited)).toEqual(pickSched(card));
    expect(previewDue(s, edited, when)).toEqual(preview);
    expect(await textOf(db, card.id)).toEqual(['Where does glycolysis happen?', 'In the cytoplasm']);
  });

  it('the snapshot taken when the card appeared still saves its rating after a text edit', async () => {
    const s = await scheduler();
    const { cards } = await fillA(db);
    const snap = snapshotOf((await db.cards.get(cards[1].id))!);
    await saveText(db, cards[1].id, { front: 'Glycolysis?', back: 'Cytoplasm' });
    const result = await saveRating(db, s, snap, Rating.Good, at(6 * DAY));
    expect(result.status).toBe('saved');
    expect(await db.reviews.where('cardId').equals(cards[1].id).count()).toBe(2);
  });

  it("returns 'missing' for a card deleted meanwhile, alone or with its deck, and writes nothing", async () => {
    const { a, cards } = await fillA(db);
    await deleteNote(db, cards[0].id);
    expect(await saveText(db, cards[0].id, { front: 'x', back: 'y' })).toBe('missing');
    await deleteDeck(db, a.id);
    expect(await saveText(db, cards[1].id, { front: 'x', back: 'y' })).toBe('missing');
    expect(await db.cards.count()).toBe(0);
  });
});

describe('the last-export record (v3 A3, D124)', () => {
  it('is written only after the download call returns, and is never in the file', async () => {
    const store = fakeLocalStorage();
    await fillA(db);
    const now = at(2 * DAY);
    // A download that throws: nothing recorded.
    await expect(
      exportToFile(db, now, () => {
        throw new Error('blocked');
      }),
    ).rejects.toThrow('blocked');
    expect(store.has(LAST_EXPORT_KEY)).toBe(false);
    expect(readLastExport()).toBeNull();

    let file = '';
    const name = await exportToFile(db, now, (n, text) => {
      // Still not recorded while the download runs.
      expect(store.has(LAST_EXPORT_KEY)).toBe(false);
      file = text;
      expect(n).toBe('nigiri-backup-2026-11-11.json');
    });
    expect(name).toBe('nigiri-backup-2026-11-11.json');
    expect(readLastExport()?.toISOString()).toBe(now.toISOString());
    expect(file).not.toContain('last-export');
    expect(Object.keys(JSON.parse(file))).toEqual(['app', 'format', 'exportedAt', 'scheduler', 'decks', 'notes', 'cards', 'reviews', 'tests', 'settings']);
    expect(checkBackup(file).ok).toBe(true);
  });

  it('reads as none when storage is missing, blocked or holds something that is not a date', () => {
    expect(readLastExport()).toBeNull();
    const store = fakeLocalStorage();
    store.set(LAST_EXPORT_KEY, 'not a date');
    expect(readLastExport()).toBeNull();
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
    };
    expect(readLastExport()).toBeNull();
  });

  it('says when, by local calendar day', () => {
    const now = at(6 * 60 * MIN); // Monday 16:00 in New York
    // The time is in the device's own clock format (D58): "4:05 PM", "4:05 pm" or "16:05".
    expect(lastExportLine(null, now)).toBe('Not exported from this browser yet.');
    expect(lastExportLine(new Date('2026-11-09T21:05:00Z'), now)).toMatch(/^Last exported today at (4:05\s?(PM|pm|p\.m\.)|16:05)\.$/);
    expect(lastExportLine(new Date('2026-11-08T14:12:00Z'), now)).toMatch(/^Last exported yesterday at (0?9:12\s?(AM|am|a\.m\.)|09:12)\.$/);
    expect(lastExportLine(new Date('2026-11-01T15:00:00Z'), now)).toBe('Last exported Nov 1.');
    expect(lastExportLine(new Date('2025-11-20T15:00:00Z'), now)).toBe('Last exported Nov 20, 2025.');
  });
});

describe('onboarding after the last deck is deleted (v3 A5)', () => {
  it('a device with decks and no flag gets the flag at startup; one with no decks does not', () => {
    const store = fakeLocalStorage();
    markOnboardedIfDecks(0);
    expect(readOnboarded()).toBe(false);
    markOnboardedIfDecks(2);
    expect(store.get(ONBOARDED_KEY)).toBe('1');
    expect(readOnboarded()).toBe(true);
  });
});

describe('loadSnapshot reads in one transaction (v3 A5)', () => {
  it('never counts a review whose card is gone, even when a delete runs alongside', async () => {
    await fillB(db);
    const { a } = await fillA(db);
    const now = at(1 * DAY + 30 * MIN);
    const [snap] = await Promise.all([loadSnapshot(db, now), deleteDeck(db, a.id)]);
    const ids = new Set(snap.cards.map((c) => c.id));
    expect(snap.recentReviews.every((r) => ids.has(r.cardId))).toBe(true);
    expect(snap.decks.some((d) => d.id === a.id)).toBe(snap.cards.some((c) => c.deckId === a.id));
    // LS-7 T2: "first seen today" agrees with the rest. Every card reviewed today has its first review,
    // and no first review names a card the snapshot doesn't have. (Separate reads fail this: the cards
    // and reviews come from before the delete, the first-review read from after it.)
    const todayStart = startOfLocalDay(now).getTime();
    const reviewedToday = new Set(snap.recentReviews.filter((r) => r.reviewTime.getTime() >= todayStart).map((r) => r.cardId));
    expect(reviewedToday.size).toBeGreaterThan(0);
    for (const id of reviewedToday) expect(snap.firstReviewAt.has(id), `first review of ${id}`).toBe(true);
    for (const id of snap.firstReviewAt.keys()) expect(ids.has(id), `card ${id}`).toBe(true);
  });
});
