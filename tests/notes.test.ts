// R-C1 (D140, D141; mockups/r-c1-plan.md §7, LS-19E's tests 1–18): the version 2 upgrade from a raw
// version 1 database, backup format 2, Both directions, and one card per note per local day. Vitest,
// fake-indexeddb and the real pinned ts-fsrs; T0 = 2026-11-09T15:00Z (10:00 on Monday in New York).
import { afterEach, describe, expect, it } from 'vitest';
import { Dexie } from 'dexie';
import { Rating } from 'ts-fsrs';
import { checkBackup, exportBackupText, readAll, restoreBackup } from '../src/lib/backup';
import { createDb, type Card, type CardV1, type Deck, type NigiriDb, type Note, type Review, type Test } from '../src/lib/db';
import { heldBackDueTomorrow, nextDueLine } from '../src/lib/doneSummary';
import { cardsPerDay, streakOf } from '../src/lib/progress';
import { activeCards, computeDue, isDueAt, leftCount, pickNext, withoutSkipped } from '../src/lib/queue';
import { resizeReveals } from '../src/lib/keyboardOffset';
import { faceOf, fromV1, noteProblem, slotsOf } from '../src/lib/notes';
import { startOverPick } from '../src/lib/pasteList';
import { addCard, saveCards, saveNoteText, saveRating, setAside, snapshotOf, undoRating, undoRecordOf, type RatingResult } from '../src/lib/saves';
import { SCHED_KEYS, isNewCard, newCardFields, reviewCard, type Scheduler } from '../src/lib/scheduler';
import { preferredCard } from '../src/lib/session';
import { loadSnapshot, notesTodayOf, type Snapshot } from '../src/lib/snapshot';
import { studyEarlyCount } from '../src/lib/testCopy';
import { byWritingOrder, fitCheck, newCardShare, testApplies, daysLeft as daysLeftOf, tallyByDeck } from '../src/lib/testMode';
import { addDaysToKey, localDayKey, startOfLocalDay, startOfLocalDayOffset } from '../src/lib/time';
import { nextDueAt } from '../src/lib/today';
import { XP_PER_REVIEW, bonusDays, xpOf, type XpCard, type XpReview } from '../src/lib/xp';
import { DAY, MIN, SEC, T0, at, putDeck, scheduler } from './helpers';

const open: Dexie[] = [];
afterEach(() => {
  while (open.length) open.pop()!.close();
});
let n = 0;
const dbName = () => `nigiri-rc1-${Date.now()}-${n++}`;

type Saved = Extract<RatingResult, { status: 'saved' }>;
function saved(r: RatingResult): Saved {
  if (r.status !== 'saved') throw new Error('expected a saved rating');
  return r;
}

// ---------- A raw version 1 database: a frozen copy of version 1's schema, never the app's code ----------

/** Version 1's stores exactly as the first schema declared them (frozen here on purpose). */
const FROZEN_V1_STORES = {
  decks: 'id, createdAt',
  cards: 'id, deckId, dueAt, createdAt',
  reviews: 'id, cardId, deckId, reviewTime',
  tests: 'deckId',
  settings: 'id',
};

interface V1Fixture {
  decks: Deck[];
  cards: CardV1[];
  reviews: Review[];
  tests: Test[];
  settings: Record<string, unknown>[];
}

/**
 * Test 1's three cards: N, new; R, Good 10 days ago then Again when it came due (2 reviews, 1 lapse); P,
 * pasted, set aside with one closed span and set aside again now, flagged, its front "  x " with its spaces.
 */
function v1Fixture(s: Scheduler): V1Fixture {
  const deck: Deck = { id: 'bio', name: 'Biology', colour: 'green', createdAt: at(-30 * DAY) };
  const nCard: CardV1 = { ...newCardFields(s, 'N', at(-3 * DAY)), id: 'N', deckId: 'bio', front: 'Osmosis', back: 'Water moving', createdAt: at(-3 * DAY) };
  let rCard: CardV1 = { ...newCardFields(s, 'R', at(-20 * DAY)), id: 'R', deckId: 'bio', front: 'What is **ATP**?', back: '- energy\n- currency', createdAt: at(-20 * DAY) };
  const reviews: Review[] = [];
  const r1 = reviewCard(s, rCard, Rating.Good, at(-10 * DAY));
  reviews.push({ ...r1.revlog, id: 'rv1', cardId: 'R', deckId: 'bio' });
  rCard = { ...rCard, ...r1.card };
  const r2 = reviewCard(s, rCard, Rating.Again, rCard.dueAt);
  reviews.push({ ...r2.revlog, id: 'rv2', cardId: 'R', deckId: 'bio' });
  rCard = { ...rCard, ...r2.card };
  const pCard: CardV1 = {
    ...newCardFields(s, 'P', at(-2 * DAY)),
    id: 'P',
    deckId: 'bio',
    front: '  x ',
    back: 'y\n',
    createdAt: at(-2 * DAY),
    origin: 'paste',
    suspendedAt: at(-1 * DAY),
    flaggedAt: at(-1 * DAY + MIN),
    suspendedSpans: [{ from: at(-2 * DAY + MIN), to: at(-2 * DAY + 2 * MIN) }],
  };
  return {
    decks: [deck],
    cards: [nCard, rCard, pCard],
    reviews,
    tests: [{ deckId: 'bio', date: addDaysToKey(localDayKey(T0), 5) }],
    settings: [{ id: 'settings', minutesPerDay: 25, lastWhatsNewSeen: null, dailyGoalXp: 100, subjects: ['Biology'] }],
  };
}

/** Writes the fixture through a Dexie that only knows version 1's frozen schema, and closes it. */
async function writeV1(name: string, f: V1Fixture): Promise<void> {
  const v1 = new Dexie(name);
  v1.version(1).stores(FROZEN_V1_STORES);
  await v1.open();
  await v1.table('decks').bulkAdd(f.decks);
  await v1.table('cards').bulkAdd(f.cards);
  await v1.table('reviews').bulkAdd(f.reviews);
  await v1.table('tests').bulkAdd(f.tests);
  await v1.table('settings').bulkAdd(f.settings);
  v1.close();
}

/** The database's records with the frozen version 1 schema (to see it untouched), and its native version. */
async function readV1(name: string) {
  const v1 = new Dexie(name);
  v1.version(1).stores(FROZEN_V1_STORES);
  await v1.open();
  open.push(v1);
  const out = {
    version: v1.backendDB().version,
    stores: [...v1.backendDB().objectStoreNames].sort(),
    cards: await v1.table('cards').toArray(),
    reviews: await v1.table('reviews').toArray(),
    decks: await v1.table('decks').toArray(),
    tests: await v1.table('tests').toArray(),
    settings: await v1.table('settings').toArray(),
  };
  v1.close();
  return out;
}

async function openV2(name: string): Promise<NigiriDb> {
  const db = createDb(name);
  await db.open();
  open.push(db);
  return db;
}

/** A card's version 1 record minus its text and origin: what the upgraded card must equal, plus noteId and slot. */
function withoutText(c: CardV1) {
  const rest: Record<string, unknown> = { ...c };
  delete rest.front;
  delete rest.back;
  delete rest.origin;
  return rest;
}

describe('1. the version 2 upgrade from a raw version 1 database', () => {
  it('3 notes with id = card id and the exact text and origin; cards value-equal plus noteId and fwd; reviews, decks, tests and settings deep-equal', async () => {
    const s = await scheduler();
    const f = v1Fixture(s);
    const name = dbName();
    await writeV1(name, f);
    const db = await openV2(name);
    // R-C3 (D152): version 3 (30) has the same stores and no upgrade of its own, so a version 1 database lands at 30
    // with exactly what the version 2 upgrade wrote.
    expect(db.backendDB().version).toBe(30);
    const notes = (await db.notes.toArray()).sort((a, b) => a.id.localeCompare(b.id));
    expect(notes).toEqual(
      [...f.cards]
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((c) => ({ id: c.id, deckId: c.deckId, kind: 'basic', front: c.front, back: c.back, createdAt: c.createdAt, ...(c.origin ? { origin: c.origin } : {}) })),
    );
    expect(notes.find((x) => x.id === 'P')!.front).toBe('  x ');
    expect(notes.find((x) => x.id === 'P')!.back).toBe('y\n');
    expect('origin' in notes.find((x) => x.id === 'N')!).toBe(false);
    for (const v1 of f.cards) {
      const card = (await db.cards.get(v1.id))!;
      expect(card).toEqual({ ...withoutText(v1), noteId: v1.id, slot: 'fwd' });
      for (const key of ['front', 'back', 'origin']) expect(key in card).toBe(false);
      for (const key of SCHED_KEYS) expect(card[key]).toEqual(v1[key]);
      expect([card.suspendedAt, card.flaggedAt, card.suspendedSpans]).toEqual([v1.suspendedAt, v1.flaggedAt, v1.suspendedSpans]);
    }
    expect((await db.cards.get('R'))!.lapses).toBe(1);
    expect(await db.reviews.toArray()).toEqual(f.reviews);
    expect(await db.decks.toArray()).toEqual(f.decks);
    expect(await db.tests.toArray()).toEqual(f.tests);
    expect(await db.settings.toArray()).toEqual(f.settings);
    expect(noteProblem(await db.notes.toArray(), await db.cards.toArray())).toBeNull();
  });
});

// ---------- Test 2: v1 vs v2 numbers. A frozen copy of version 1's queue rules (the code before R-C1). ----------

function v1Share(deckCards: readonly CardV1[], test: Test | undefined, firstReviewAt: ReadonlyMap<string, Date>, now: Date) {
  if (!testApplies(test, now)) return null;
  const today = localDayKey(now);
  const unseen = deckCards.filter(isNewCard).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : 1));
  let firstSeenToday = 0;
  for (const c of deckCards) {
    const first = firstReviewAt.get(c.id);
    if (first && localDayKey(first) === today) firstSeenToday++;
  }
  const share = newCardShare(unseen.length, firstSeenToday, daysLeftOf(test.date, now));
  return new Set(unseen.slice(0, share).map((c) => c.id));
}

function v1ComputeDue(cards: readonly CardV1[], tests: ReadonlyMap<string, Test>, firstReviewAt: ReadonlyMap<string, Date>, now: Date) {
  const active = cards.filter((c) => c.suspendedAt == null);
  const allowed = new Map<string, Set<string> | null>();
  for (const deckId of new Set(active.map((c) => c.deckId))) allowed.set(deckId, v1Share(active.filter((c) => c.deckId === deckId), tests.get(deckId), firstReviewAt, now));
  const studied: CardV1[] = [];
  const fresh: CardV1[] = [];
  const heldBack = new Set<string>();
  for (const c of active) {
    if (c.dueAt.getTime() > now.getTime()) continue;
    if (!isNewCard(c)) studied.push(c);
    else if (allowed.get(c.deckId) && !allowed.get(c.deckId)!.has(c.id)) heldBack.add(c.id);
    else fresh.push(c);
  }
  const order = (a: CardV1, b: CardV1) => a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : 1);
  studied.sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime() || order(a, b));
  fresh.sort(order);
  const due = [...studied, ...fresh];
  return { due, dueIds: new Set(due.map((c) => c.id)), heldBack, allowed };
}

function v1NextDueAt(cards: readonly CardV1[], dueIds: ReadonlySet<string>, heldBack: ReadonlySet<string>, now: Date): Date | null {
  let best: number | null = null;
  const tomorrow = startOfLocalDayOffset(now, 1).getTime();
  for (const c of cards) {
    if (dueIds.has(c.id)) continue;
    const t = heldBack.has(c.id) ? tomorrow : c.dueAt.getTime();
    if (best === null || t < best) best = t;
  }
  return best === null ? null : new Date(best);
}

/**
 * Version 1's XP for the fixture, frozen as numbers (CR-19G test 2: never the new code). Counted by hand from
 * v1Fixture: review XP 10 per card per local day: only R was reviewed, on two different days (Good 10 days
 * ago, Again when it came due about 4.8 days later) = 20. Writing XP 15 per written card: N and R (P was
 * pasted) = 30. The R3 bonus, 20 a day: the day of R's first review (nothing was waiting) and the day of its
 * second (R, the one card waiting, was reviewed) = 40. Total 90.
 */
const V1_XP = { review: 20, writing: 30, bonus: 40, total: 90 } as const;

describe('2. the same fixture at T0 + 1 day, version 1 vs version 2', () => {
  it('equal XP parts, streak, computeDue order, allowed, fit and nextDueAt', async () => {
    const s = await scheduler();
    const f = v1Fixture(s);
    const name = dbName();
    await writeV1(name, f);
    const db = await openV2(name);
    const now = at(DAY);
    const snap = await loadSnapshot(db, now);
    const lite = f.reviews.map((r) => ({ id: r.id, cardId: r.cardId, reviewTime: r.reviewTime, dueAt: r.dueAt }));
    const tests = new Map(f.tests.map((t) => [t.deckId, t]));
    // XP and the streak.
    expect(xpOf(snap.cards, lite, snap.notes)).toEqual(V1_XP);
    // The hand count's facts: R's two reviews fall on two different local days.
    expect(new Set(f.reviews.map((r) => localDayKey(r.reviewTime))).size).toBe(2);
    expect(streakOf(cardsPerDay(lite), now)).toEqual(streakOf(cardsPerDay(f.reviews), now));
    // The queue: the same cards in the same order, the same share and held-back set, no card resting.
    const v2 = computeDue({ cards: activeCards(snap.cards), tests: snap.tests, firstReviewAt: snap.firstReviewAt, notesToday: notesTodayOf(snap, now), now });
    const v1 = v1ComputeDue(f.cards, tests, snap.firstReviewAt, now);
    expect(v2.due.map((c) => c.id)).toEqual(v1.due.map((c) => c.id));
    expect([...(v2.shares.get('bio')?.allowed ?? [])]).toEqual([...(v1.allowed.get('bio') ?? [])]);
    expect([...v2.heldBack]).toEqual([...v1.heldBack]);
    expect(v2.resting.size).toBe(0);
    // The fit check counts cards: the same 3 (P is set aside on both sides).
    const tally = tallyByDeck(snap.cards);
    expect(fitCheck([{ deckId: 'bio', cardCount: tally.get('bio')!.active, test: tests.get('bio') }], 25, now)).toEqual(
      fitCheck([{ deckId: 'bio', cardCount: f.cards.filter((c) => c.suspendedAt == null).length, test: tests.get('bio') }], 25, now),
    );
    // When the next card comes due.
    expect(nextDueAt(activeCards(snap.cards), v2, now)).toEqual(v1NextDueAt(f.cards.filter((c) => c.suspendedAt == null), v1.dueIds, v1.heldBack, now));
  });
});

describe('3. an upgrade that throws', () => {
  it('open rejects, and the database reopens at version 1, unchanged', async () => {
    const s = await scheduler();
    const f = v1Fixture(s);
    const name = dbName();
    await writeV1(name, f);
    const before = await readV1(name);
    const broken = createDb(name, {
      migrate: () => {
        throw new Error('test: the upgrade fails');
      },
    });
    await expect(broken.open()).rejects.toThrow();
    broken.close();
    const after = await readV1(name);
    expect(after.version).toBe(10);
    expect(after.stores).toEqual(['cards', 'decks', 'reviews', 'settings', 'tests']);
    expect(after).toEqual(before);
    // And a working build upgrades it afterwards.
    const db = await openV2(name);
    expect(await db.notes.count()).toBe(3);
  });
});

/** A format 1 file of the fixture, as version 1's Export wrote it. */
function format1File(f: V1Fixture): string {
  return JSON.stringify({
    app: 'nigiri',
    format: 1,
    exportedAt: T0.toISOString(),
    scheduler: { package: 'ts-fsrs', version: '6.0.0', model: 'FSRS-7' },
    decks: f.decks,
    cards: f.cards.map(({ origin, ...c }) => ({
      ...c,
      suspendedAt: c.suspendedAt ?? null,
      flaggedAt: c.flaggedAt ?? null,
      suspendedSpans: c.suspendedSpans ?? [],
      ...(origin === 'paste' ? { origin } : {}),
    })),
    reviews: f.reviews,
    tests: f.tests,
    settings: { minutesPerDay: 25, lastWhatsNewSeen: null, dailyGoalXp: 100, subjects: ['Biology'] },
  });
}

const sortById = <T extends { id: string }>(xs: T[]) => [...xs].sort((a, b) => a.id.localeCompare(b.id));
/** Marks as Export writes them (a card from before the marks reads as none set). */
const normCards = (cs: Card[]) => sortById(cs).map((c) => ({ ...c, suspendedAt: c.suspendedAt ?? null, flaggedAt: c.flaggedAt ?? null, suspendedSpans: c.suspendedSpans ?? [] }));

describe('4. a format 1 file', () => {
  it('restores to the same records as the upgrade; its export is format 2; a second export matches except exportedAt', async () => {
    const s = await scheduler();
    const f = v1Fixture(s);
    const name = dbName();
    await writeV1(name, f);
    const upgraded = await readAll(await openV2(name));

    const restored = await openV2(dbName());
    const res = await restoreBackup(restored, format1File(f));
    expect(res.ok).toBe(true);
    const back = await readAll(restored);
    expect(sortById(back.notes)).toEqual(sortById(upgraded.notes));
    expect(normCards(back.cards)).toEqual(normCards(upgraded.cards));
    expect(sortById(back.reviews)).toEqual(sortById(upgraded.reviews));
    expect(back.decks).toEqual(upgraded.decks);
    expect(back.tests).toEqual(upgraded.tests);
    expect(back.settings).toEqual(upgraded.settings);

    const first = JSON.parse(await exportBackupText(restored, at(MIN)));
    expect(first.format).toBe(3);
    expect(first.notes).toHaveLength(3);
    expect(first.cards.every((c: Record<string, unknown>) => !('front' in c) && !('back' in c) && !('origin' in c))).toBe(true);
    const again = await openV2(dbName());
    expect((await restoreBackup(again, JSON.stringify(first))).ok).toBe(true);
    const second = JSON.parse(await exportBackupText(again, at(2 * MIN)));
    expect({ ...second, exportedAt: null }).toEqual({ ...first, exportedAt: null });
  });
});

describe('5. a format 2 file that breaks the notes rules is refused, with nothing changed', () => {
  it('unknown noteId; a note with no cards; two fwd; rev without fwd; card and note in different decks; slot x', async () => {
    const s = await scheduler();
    const db = await openV2(dbName());
    const deck = await putDeck(db);
    const other = await putDeck(db, 'Chemistry', 'yellow');
    await saveCards(db, s, [{ id: 'a', deckId: deck.id, front: 'A', back: 'B', both: true }, { id: 'b', deckId: deck.id, front: 'C', back: 'D' }], T0);
    await saveCards(db, s, [{ id: 'c', deckId: other.id, front: 'E', back: 'F' }], T0);
    const good = JSON.parse(await exportBackupText(db, at(MIN)));
    expect(checkBackup(JSON.stringify(good)).ok).toBe(true);
    const before = JSON.stringify(await readAll(db));
    type F = { notes: Record<string, unknown>[]; cards: Record<string, unknown>[] };
    const card = (f: F, noteId: string, slot: string) => f.cards.find((c) => c.noteId === noteId && c.slot === slot)!;
    const cases: [string, (f: F) => void, string][] = [
      ['unknown noteId', (f) => (card(f, 'b', 'fwd').noteId = 'nobody'), "A card's text isn't in this backup."],
      ['a note with no cards', (f) => f.notes.push({ ...f.notes.find((x) => x.id === 'b')!, id: 'lonely' }), "This backup has a card's text without the card."],
      ['two fwd', (f) => (card(f, 'a', 'rev').slot = 'fwd'), 'This backup lists the same card twice.'],
      ['rev without fwd', (f) => (f.cards = f.cards.filter((c) => !(c.noteId === 'a' && c.slot === 'fwd'))), "A reverse card in this backup doesn't match its card."],
      ['rev on a basic note', (f) => f.cards.push({ ...card(f, 'b', 'fwd'), id: 'extra', cardId: 'extra', slot: 'rev' }), "A reverse card in this backup doesn't match its card."],
      ['card and note in different decks', (f) => (card(f, 'b', 'fwd').deckId = other.id), 'A card is in a different deck than its text.'],
      ['slot x', (f) => (card(f, 'b', 'fwd').slot = 'x'), "A card has a setting Nigiri doesn't know."],
      // R-C3: format 3 knows 'cloze' (a front without blanks is refused as broken blanks); format 2 doesn't (kinds tied to format).
      ['a kind Nigiri does not know', (f) => (f.notes.find((x) => x.id === 'b')!.kind = 'image'), "A card has a setting Nigiri doesn't know."],
      ['a Cloze note in a format 2 file', (f) => ((f as unknown as { format: number }).format = 2, (f.notes.find((x) => x.id === 'b')!.kind = 'cloze')), "A card has a setting Nigiri doesn't know."],
      ['a Cloze note whose front has no blank', (f) => (f.notes.find((x) => x.id === 'b')!.kind = 'cloze'), "A card's blanks in this backup can't be read."],
    ];
    for (const [what, mutate, message] of cases) {
      const f = structuredClone(good) as F;
      mutate(f);
      const res = await restoreBackup(db, JSON.stringify(f));
      expect(res.ok, what).toBe(false);
      if (!res.ok) expect(res.message, what).toBe(message);
      expect(JSON.stringify(await readAll(db)), what).toBe(before);
    }
    // R-C3: format 3 is this build's; a format 4 file is refused with the "different version" line.
    const four = checkBackup(JSON.stringify({ ...good, format: 4 }));
    expect(four.ok).toBe(false);
    if (!four.ok) expect(four.message).toMatch(/different version of Nigiri \(format 4\)/);
  });
});

describe('6. Both directions on Add card', () => {
  it('1 note + 2 New cards due T0; forward id = draft id; reverse id differs; cardId = own id; forward made first; a retry is already; writing XP +15', async () => {
    const s = await scheduler();
    const db = await openV2(dbName());
    const deck = await putDeck(db);
    const xp0 = xpOf(await db.cards.toArray(), [], await db.notes.toArray());
    const res = await addCard(db, s, { id: 'draft-1', deckId: deck.id, front: 'Osmosis', back: 'Water moving', both: true }, T0);
    expect(res.status).toBe('added');
    expect(res.count).toBe(2);
    expect(await db.notes.count()).toBe(1);
    const cards = await db.cards.toArray();
    expect(cards).toHaveLength(2);
    const fwd = cards.find((c) => c.slot === 'fwd')!;
    const rev = cards.find((c) => c.slot === 'rev')!;
    expect(fwd.id).toBe('draft-1');
    expect(rev.id).not.toBe('draft-1');
    for (const c of cards) {
      expect(c.noteId).toBe('draft-1');
      expect(c.cardId).toBe(c.id);
      expect(c.state).toBe(0);
      expect(c.dueAt.getTime()).toBe(T0.getTime());
    }
    expect(fwd.createdAt.getTime()).toBeLessThan(rev.createdAt.getTime());
    const note = (await db.notes.get('draft-1'))!;
    expect([note.kind, note.createdAt.getTime()]).toEqual(['reverse', fwd.createdAt.getTime()]);
    expect(faceOf(note, 'rev')).toEqual({ prompt: 'Water moving', answer: 'Osmosis' });
    // A double tap or a retry after a save that committed: already, nothing more.
    const retry = await addCard(db, s, { id: 'draft-1', deckId: deck.id, front: 'Osmosis ', back: 'Water moving', both: true }, at(SEC));
    expect(retry.status).toBe('already');
    expect(retry.cards).toHaveLength(2);
    expect(await db.cards.count()).toBe(2);
    expect(xpOf(await db.cards.toArray(), [], await db.notes.toArray()).writing - xp0.writing).toBe(15);
  });
});

/** One basic card, rated Good at T0 and again 5 days on, and its database. */
async function reviewedForward() {
  const s = await scheduler();
  const db = await openV2(dbName());
  const deck = await putDeck(db);
  const { card } = await addCard(db, s, { id: 'f', deckId: deck.id, front: 'Mitosis', back: 'Cell division' }, at(-DAY));
  const one = saved(await saveRating(db, s, snapshotOf(card), Rating.Good, T0));
  saved(await saveRating(db, s, snapshotOf(one.card), Rating.Good, at(5 * DAY)));
  return { s, db, deck };
}

describe('7. the reverse card added later', () => {
  it('to a reviewed forward card: one New reverse card, the forward card identical; a second call still makes one', async () => {
    const { s, db } = await reviewedForward();
    const fwdBefore = (await db.cards.get('f'))!;
    const reviewsBefore = await db.reviews.toArray();
    const now = at(6 * DAY);
    const res = await saveNoteText(db, s, 'f', { front: 'Mitosis', back: 'Cell division', both: true }, now);
    expect(res.status).toBe('saved');
    const cards = await db.cards.where('noteId').equals('f').toArray();
    expect(cards).toHaveLength(2);
    const rev = cards.find((c) => c.slot === 'rev')!;
    expect([rev.state, rev.reps, rev.lapses, rev.lastReviewAt, rev.cardId]).toEqual([0, 0, 0, null, rev.id]);
    expect(rev.dueAt.getTime()).toBe(now.getTime());
    expect(rev.createdAt.getTime()).toBe(now.getTime());
    expect(rev.stability).not.toBe(fwdBefore.stability); // never a copy of the forward card's schedule
    expect(await db.cards.get('f')).toEqual(fwdBefore);
    expect(await db.reviews.toArray()).toEqual(reviewsBefore);
    expect((await db.notes.get('f'))!.kind).toBe('reverse');
    await saveNoteText(db, s, 'f', { front: 'Mitosis', back: 'Cell division', both: true }, at(6 * DAY + MIN));
    expect((await db.cards.where('noteId').equals('f').toArray()).filter((c) => c.slot === 'rev')).toHaveLength(1);
  });
});

describe('8. the reverse card turned off', () => {
  it('the reverse card and its reviews go, the rest stays; review XP drops 10 per day the reverse card was reviewed', async () => {
    const { s, db } = await reviewedForward();
    await saveNoteText(db, s, 'f', { front: 'Mitosis', back: 'Cell division', both: true }, at(6 * DAY));
    const rev = (await db.cards.where('noteId').equals('f').toArray()).find((c) => c.slot === 'rev')!;
    // The reverse card reviewed on two days (day 7 and day 12), never on the same day as the forward card.
    const r1 = saved(await saveRating(db, s, snapshotOf(rev), Rating.Good, at(7 * DAY)));
    saved(await saveRating(db, s, snapshotOf(r1.card), Rating.Good, at(12 * DAY)));
    const xpWith = xpOf(await db.cards.toArray(), await db.reviews.toArray(), await db.notes.toArray());
    const fwd = (await db.cards.get('f'))!;
    const fwdReviews = await db.reviews.where('cardId').equals('f').toArray();
    // D143(3): the sheet's confirm named the reverse card's 2 reviews, so the save may delete them.
    const res = await saveNoteText(db, s, 'f', { front: 'Mitosis', back: 'Cell division', both: false, reverseReviews: 2 }, at(13 * DAY));
    expect(res.status === 'saved' && res.cards.map((c) => c.id)).toEqual(['f']);
    expect(await db.cards.get(rev.id)).toBeUndefined();
    expect(await db.reviews.where('cardId').equals(rev.id).count()).toBe(0);
    expect(await db.cards.get('f')).toEqual(fwd);
    expect(await db.reviews.toArray()).toEqual(fwdReviews);
    expect((await db.notes.get('f'))!.kind).toBe('basic');
    const xpWithout = xpOf(await db.cards.toArray(), await db.reviews.toArray(), await db.notes.toArray());
    // Hand count: the forward card has 2 review days (T0, T0 + 5) = 20; the reverse card 2 more (T0 + 7, + 12) = 20.
    expect(xpWith.review).toBe(40);
    expect(xpWithout.review).toBe(20);
    expect(xpWith.review - xpWithout.review).toBe(2 * XP_PER_REVIEW);
    expect(xpWithout.writing).toBe(xpWith.writing); // the note stays: writing XP is unchanged
  });
});

// ---------- Tests 9–17: one card per note per local day (D141), through the database ----------

/** `notes` Both directions notes saved at `made`, in one batch, in deck `deck` with an optional test. */
async function reverseDeck(count: number, made: Date, testIn?: number) {
  const s = await scheduler();
  const db = await openV2(dbName());
  const deck = await putDeck(db);
  const drafts = Array.from({ length: count }, (_, i) => ({ id: `n${i + 1}`, deckId: deck.id, front: `F${i + 1}`, back: `R${i + 1}`, both: true }));
  await saveCards(db, s, drafts, made);
  if (testIn !== undefined) await db.tests.put({ deckId: deck.id, date: addDaysToKey(localDayKey(T0), testIn) });
  return { s, db, deck };
}

/** The name a card goes by in these tests: F1 for note n1's forward card, R1 for its reverse card. */
const nameOf = (snap: Snapshot) => (c: Card) => {
  const note = snap.notesById.get(c.noteId)!;
  return faceOf(note, c.slot).prompt;
};

function dueAt(snap: Snapshot, now: Date, opts: { early?: boolean; skipped?: ReadonlySet<string> } = {}) {
  const res = computeDue(
    { cards: activeCards(snap.cards), tests: snap.tests, firstReviewAt: snap.firstReviewAt, notesToday: notesTodayOf(snap, now), now },
    { includeHeldBack: opts.early },
  );
  const name = nameOf(snap);
  const byId = new Map(snap.cards.map((c) => [c.id, c]));
  return {
    res,
    due: withoutSkipped(res.due, opts.skipped ?? new Set()).map(name),
    resting: [...res.resting].map((id) => name(byId.get(id)!)).sort(),
    heldBack: res.heldBack.size,
  };
}

describe('9–11. a note shows one card a day', () => {
  it('9: both New: due [F]; after Good on F, due [] and resting {R}; the next local day due [R]', async () => {
    const { s, db } = await reverseDeck(1, at(-MIN));
    let snap = await loadSnapshot(db, T0);
    expect(dueAt(snap, T0).due).toEqual(['F1']);
    expect(dueAt(snap, T0).resting).toEqual(['R1']);
    const f = dueAt(snap, T0).res.due[0];
    saved(await saveRating(db, s, snapshotOf(f), Rating.Good, T0));
    snap = await loadSnapshot(db, at(MIN));
    expect(dueAt(snap, at(MIN)).due).toEqual([]);
    expect(dueAt(snap, at(MIN)).resting).toEqual(['R1']);
    const tomorrow = startOfLocalDayOffset(T0, 1);
    snap = await loadSnapshot(db, tomorrow);
    expect(dueAt(snap, tomorrow).due).toEqual(['R1']);
    expect(dueAt(snap, tomorrow).resting).toEqual([]);
  });

  it('10: Again on F: at T0 + 30 s "left" is 1; at T0 + 60 s due [F] with R resting', async () => {
    const { s, db } = await reverseDeck(1, at(-MIN));
    const snap0 = await loadSnapshot(db, T0);
    const f = dueAt(snap0, T0).res.due[0];
    saved(await saveRating(db, s, snapshotOf(f), Rating.Again, T0));
    const t30 = at(30 * SEC);
    let snap = await loadSnapshot(db, t30);
    const session = new Set([f.id]);
    const d30 = dueAt(snap, t30);
    expect(d30.due).toEqual([]);
    expect(d30.resting).toEqual(['R1']);
    expect(leftCount(d30.res.due, activeCards(snap.cards), session, t30)).toBe(1);
    // The 90 s wait is for F, never for the resting R.
    const wait = pickNext(d30.res.due, activeCards(snap.cards), session, t30);
    expect(wait.kind === 'wait' && nameOf(snap)(wait.card)).toBe('F1');
    const t60 = at(60 * SEC);
    snap = await loadSnapshot(db, t60);
    expect(dueAt(snap, t60).due).toEqual(['F1']);
    expect(dueAt(snap, t60).resting).toEqual(['R1']);
  });

  it('11: Review siblings due T0 − 2 d and T0 − 1 d: due [F]; after F, R rests; the next day R shows', async () => {
    const s = await scheduler();
    const db = await openV2(dbName());
    const deck = await putDeck(db);
    // Good on a new card always waits the same time, so each Good is timed to come due when wanted.
    const probe = newCardFields(s, 'probe', at(-30 * DAY));
    const wait = reviewCard(s, probe, Rating.Good, at(-30 * DAY)).card.dueAt.getTime() - at(-30 * DAY).getTime();
    await saveCards(db, s, [{ id: 'n1', deckId: deck.id, front: 'F1', back: 'R1', both: true }], at(-20 * DAY));
    const [fwd, rev] = (await db.cards.where('noteId').equals('n1').toArray()).sort((a, b) => (a.slot === 'fwd' ? -1 : b.slot === 'fwd' ? 1 : 0));
    saved(await saveRating(db, s, snapshotOf(fwd), Rating.Good, new Date(at(-2 * DAY).getTime() - wait)));
    saved(await saveRating(db, s, snapshotOf(rev), Rating.Good, new Date(at(-1 * DAY).getTime() - wait)));
    let snap = await loadSnapshot(db, T0);
    expect(snap.cards.map((c) => c.dueAt.getTime()).sort()).toEqual([at(-2 * DAY).getTime(), at(-DAY).getTime()]);
    expect(dueAt(snap, T0).due).toEqual(['F1']);
    expect(dueAt(snap, T0).resting).toEqual(['R1']);
    saved(await saveRating(db, s, snapshotOf(snap.cards.find((c) => c.slot === 'fwd')!), Rating.Good, T0));
    snap = await loadSnapshot(db, at(MIN));
    expect(dueAt(snap, at(MIN)).due).toEqual([]);
    expect(dueAt(snap, at(MIN)).resting).toEqual(['R1']);
    const tomorrow = startOfLocalDayOffset(T0, 1);
    snap = await loadSnapshot(db, tomorrow);
    expect(dueAt(snap, tomorrow).due).toEqual(['R1']);
  });
});

describe('12–13. Test mode with Both directions', () => {
  it('12: ten Reverse notes, test T0 + 5 d: shown F1–F4, held back 16 (R-C3, D153: a sibling with no slot left is held back by the share, not resting); a Good-only session is exactly 4 cards; the next day R1–R4', async () => {
    const { s, db } = await reverseDeck(10, at(-60 * MIN), 5);
    let snap = await loadSnapshot(db, T0);
    const d0 = dueAt(snap, T0);
    expect(d0.due).toEqual(['F1', 'F2', 'F3', 'F4']);
    expect(d0.resting).toEqual([]);
    expect(d0.heldBack).toBe(16);
    expect(d0.res.shares.values().next().value!.shown).toBe(4);
    // A session rating Good until Done.
    const session = new Set<string>();
    let now = T0;
    const rated: string[] = [];
    for (let i = 0; i < 30; i++) {
      snap = await loadSnapshot(db, now);
      const { res } = dueAt(snap, now);
      const pick = pickNext(res.due, activeCards(snap.cards), session, now);
      if (pick.kind !== 'card') break;
      rated.push(nameOf(snap)(pick.card));
      saved(await saveRating(db, s, snapshotOf(pick.card), Rating.Good, now));
      session.add(pick.card.id);
      now = new Date(now.getTime() + 10 * SEC);
    }
    expect(rated).toEqual(['F1', 'F2', 'F3', 'F4']);
    const tomorrow = startOfLocalDayOffset(T0, 1);
    snap = await loadSnapshot(db, tomorrow);
    expect(dueAt(snap, tomorrow).due).toEqual(['R1', 'R2', 'R3', 'R4']);
  });

  it('13: the same deck with study ahead: F1–F10 then R1–R10 (R-C3, D153: study-ahead lifts the rest for New cards, siblings after the others), and "Study N cards early" N = 16', async () => {
    const { db } = await reverseDeck(10, at(-60 * MIN), 5);
    const snap = await loadSnapshot(db, T0);
    const early = dueAt(snap, T0, { early: true });
    expect(early.due).toEqual([...Array.from({ length: 10 }, (_, i) => `F${i + 1}`), ...Array.from({ length: 10 }, (_, i) => `R${i + 1}`)]);
    expect(early.resting).toHaveLength(0);
    const n = early.res.due.length - dueAt(snap, T0).res.due.length;
    expect(n).toBe(16);
    expect(studyEarlyCount(n, addDaysToKey(localDayKey(T0), 5), T0)).toBe(16);
  });
});

describe('14–16. Skip, Set aside, Undo and the Next line', () => {
  it('14: Skip F keeps R resting; setting F aside gives due [R]', async () => {
    const { db } = await reverseDeck(1, at(-MIN));
    let snap = await loadSnapshot(db, T0);
    const f = snap.cards.find((c) => c.slot === 'fwd')!;
    const skipped = dueAt(snap, T0, { skipped: new Set([f.id]) });
    expect(skipped.due).toEqual([]);
    expect(skipped.resting).toEqual(['R1']);
    await setAside(db, f.id, T0);
    snap = await loadSnapshot(db, T0);
    expect(dueAt(snap, T0).due).toEqual(['R1']);
    expect(dueAt(snap, T0).resting).toEqual([]);
  });

  it("15: undoing F's rating brings F back at its question, with R still resting", async () => {
    const { s, db } = await reverseDeck(1, at(-MIN));
    let snap = await loadSnapshot(db, T0);
    const f = snap.cards.find((c) => c.slot === 'fwd')!;
    const r = saved(await saveRating(db, s, snapshotOf(f), Rating.Good, T0));
    expect(await undoRating(db, undoRecordOf(r))).toBe('undone');
    snap = await loadSnapshot(db, at(SEC));
    const d = dueAt(snap, at(SEC));
    expect(d.due).toEqual(['F1']);
    expect(d.resting).toEqual(['R1']);
    expect(preferredCard(d.res.due, { cardId: f.id, reps: 0, lastReviewAtMs: null })?.id).toBe(f.id);
  });

  it('16: with only R resting, nextDueAt is the start of tomorrow and Done says "Next: 1 card tomorrow."', async () => {
    const { s, db } = await reverseDeck(1, at(-MIN));
    let snap = await loadSnapshot(db, T0);
    saved(await saveRating(db, s, snapshotOf(snap.cards.find((c) => c.slot === 'fwd')!), Rating.Good, T0));
    const now = at(MIN);
    snap = await loadSnapshot(db, now);
    const cards = activeCards(snap.cards);
    const due = computeDue({ cards, tests: snap.tests, firstReviewAt: snap.firstReviewAt, notesToday: notesTodayOf(snap, now), now });
    expect(due.due).toHaveLength(0);
    expect(nextDueAt(cards, due, now)).toEqual(startOfLocalDayOffset(now, 1));
    expect(nextDueLine(cards, now, heldBackDueTomorrow(cards, snap.tests, snap.firstReviewAt, notesTodayOf(snap, now), now))).toBe('Next: 1 card tomorrow.');
  });
});

describe('17. the daily bonus with a resting sibling', () => {
  it("F and R both due, only F reviewed: the day still earns +20 (R's sibling came up)", () => {
    const day0 = at(-5 * DAY);
    const f: XpCard = { id: 'F', noteId: 'n', dueAt: at(20 * DAY) };
    const r: XpCard = { id: 'R', noteId: 'n', dueAt: at(-60 * MIN) };
    const reviews: XpReview[] = [
      { id: 'a', cardId: 'F', reviewTime: day0, dueAt: day0 },
      { id: 'b', cardId: 'R', reviewTime: at(-4 * DAY), dueAt: at(-4 * DAY) },
      // Today: F, due since an hour ago, is reviewed; R (due too) rests.
      { id: 'c', cardId: 'F', reviewTime: T0, dueAt: at(-2 * 60 * MIN) },
    ];
    const today = localDayKey(T0);
    expect(bonusDays([f, r], reviews).has(today)).toBe(true);
    // Were R a card of its own (no sibling), it would be waiting unreviewed: no bonus today.
    expect(bonusDays([f, { ...r, noteId: 'other' }], reviews).has(today)).toBe(false);
  });
});

describe('18. R-B carry-over (CR-19F)', () => {
  it('F1: Start over keeps a chip picked by hand; on the waiting list it picks the deck asked for', () => {
    expect(startOverPick({ fromToday: true, waitingOff: false, asked: 'bio', hasAsked: true })).toBe('bio');
    expect(startOverPick({ fromToday: true, waitingOff: true, asked: 'bio', hasAsked: true })).toBeNull();
    expect(startOverPick({ fromToday: true, waitingOff: false, asked: 'gone', hasAsked: false })).toBeNull();
    expect(startOverPick({ fromToday: false, waitingOff: false, asked: 'bio', hasAsked: true })).toBeNull();
  });
  it('H1: a pinch-zoom resize never reveals the focused field; a resize at scale 1 does', () => {
    expect(resizeReveals(1)).toBe(true);
    expect(resizeReveals(1.004)).toBe(true);
    expect(resizeReveals(1.5)).toBe(false);
    expect(resizeReveals(0.8)).toBe(false);
    expect(resizeReveals(undefined)).toBe(true);
  });
});

describe('the pure note helpers', () => {
  it('slotsOf, faceOf and fromV1', async () => {
    const s = await scheduler();
    expect(slotsOf({ kind: 'basic' })).toEqual(['fwd']);
    expect(slotsOf({ kind: 'reverse' })).toEqual(['fwd', 'rev']);
    expect(faceOf({ front: 'a', back: 'b' }, 'fwd')).toEqual({ prompt: 'a', answer: 'b' });
    expect(faceOf({ front: 'a', back: 'b' }, 'rev')).toEqual({ prompt: 'b', answer: 'a' });
    const v1: CardV1 = { ...newCardFields(s, 'x', T0), id: 'x', deckId: 'd', front: ' a ', back: 'b', createdAt: T0 };
    const { note, card } = fromV1(v1);
    expect(note).toEqual({ id: 'x', deckId: 'd', kind: 'basic', front: ' a ', back: 'b', createdAt: T0 });
    expect(card).toEqual({ ...withoutText(v1), noteId: 'x', slot: 'fwd' });
    expect(isDueAt(card, T0)).toBe(true);
    expect(byWritingOrder(card, card)).toBe(0);
    expect(startOfLocalDay(T0).getTime()).toBeLessThan(T0.getTime());
    const n: Note = note;
    expect(noteProblem([n], [card])).toBeNull();
  });
});
