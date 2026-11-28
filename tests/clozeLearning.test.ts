// R-C3 learning rules (LS-20A → D153; mockups/r-c3-plan.md §10 tests a–k). Vitest, fake-indexeddb and the real
// pinned ts-fsrs (v6 calls only, through the app's scheduler). T0 = 2026-11-09T15:00Z (10:00 Monday in New York).
// Expected values are worked out by hand from the rule, never from hardcoded intervals: a rating goes through
// saveRating (ts-fsrs), and "due tomorrow" or "due on day N" is read from the stored card.
import { afterEach, describe, expect, it } from 'vitest';
import { Rating } from 'ts-fsrs';
import { createDb, type Card, type NigiriDb } from '../src/lib/db';
import { blanksOf, makeBlank } from '../src/lib/cloze';
import { heldBackDueTomorrow, nextDueLine } from '../src/lib/doneSummary';
import { faceOf } from '../src/lib/notes';
import { activeCards, computeDue, withoutSkipped } from '../src/lib/queue';
import { saveCards, saveNoteText, saveRating, setAside, snapshotOf } from '../src/lib/saves';
import { SCHED_KEYS, newCardFields, reviewCard, type Grade } from '../src/lib/scheduler';
import { loadSnapshot, notesTodayOf, type Snapshot } from '../src/lib/snapshot';
import { planLine, studyEarlyCount } from '../src/lib/testCopy';
import { fitCheck } from '../src/lib/testMode';
import { addDaysToKey, localDayKey, startOfLocalDayOffset } from '../src/lib/time';
import { bonusDays, waitingAt } from '../src/lib/xp';
import { DAY, MIN, SEC, T0, at, putDeck, scheduler } from './helpers';

const open: NigiriDb[] = [];
afterEach(() => {
  while (open.length) open.pop()!.close();
});
let n = 0;
async function fresh(): Promise<NigiriDb> {
  const db = createDb(`nigiri-rc3-ls-${Date.now()}-${n++}`);
  await db.open();
  open.push(db);
  return db;
}

/** A card's name in these tests: its blank's words ("c1" for "{{c1::c1}}"), or a Basic card's front. */
const nameOf = (snap: Snapshot) => (c: Card) => {
  const note = snap.notesById.get(c.noteId)!;
  return note.kind === 'cloze' ? faceOf(note, c.slot).answer : note.front;
};

/** A front of `k` blanks named c1…ck, each with words outside it. */
const front = (k: number) => Array.from({ length: k }, (_, i) => `w${i + 1} {{c${i + 1}::c${i + 1}}}`).join(' ');

function dueOf(snap: Snapshot, now: Date, opts: { early?: boolean; skipped?: ReadonlySet<string> } = {}) {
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
    heldBack: [...res.heldBack].map((id) => name(byId.get(id)!)).sort(),
  };
}

/** One Cloze note of `k` blanks written a minute before T0 (and optional cards after it), a test `testIn` days on. */
async function clozeDeck(k: number, testIn?: number, extra: { basicAfter?: boolean } = {}) {
  const s = await scheduler();
  const db = await fresh();
  const deck = await putDeck(db);
  await saveCards(db, s, [{ id: 'note', deckId: deck.id, front: front(k), back: '', cloze: true }], at(-MIN));
  if (extra.basicAfter) await saveCards(db, s, [{ id: 'basic', deckId: deck.id, front: 'Basic', back: 'b' }], at(-MIN + 10 * SEC));
  if (testIn !== undefined) await db.tests.put({ deckId: deck.id, date: addDaysToKey(localDayKey(T0), testIn) });
  return { s, db, deck };
}

async function rateByName(db: NigiriDb, snap: Snapshot, name: string, grade: Grade, when: Date) {
  const s = await scheduler();
  const card = snap.cards.find((c) => nameOf(snap)(c) === name)!;
  const r = await saveRating(db, s, snapshotOf(card), grade, when);
  if (r.status !== 'saved') throw new Error('not saved');
  return r.card;
}

describe('a. 3 blanks, no test: one blank a day, and Done’s Next counts what tomorrow shows', () => {
  it('at T0 due [c1], resting {c2,c3}; after Good on c1, due [] and Next "1 card tomorrow"; tomorrow due [c2], resting {c3}', async () => {
    const { db } = await clozeDeck(3);
    let snap = await loadSnapshot(db, T0);
    let d = dueOf(snap, T0);
    expect(d.due).toEqual(['c1']);
    expect(d.resting).toEqual(['c2', 'c3']);
    const c1 = await rateByName(db, snap, 'c1', Rating.Good, T0);
    // Good on a new card waits days (FSRS-7), not tomorrow: read from the stored card, never assumed.
    expect(c1.dueAt.getTime()).toBeGreaterThan(startOfLocalDayOffset(T0, 2).getTime());
    const now = at(MIN);
    snap = await loadSnapshot(db, now);
    d = dueOf(snap, now);
    expect(d.due).toEqual([]);
    expect(d.resting).toEqual(['c2', 'c3']);
    // Tomorrow, with nothing reviewed yet that day, c2 takes the note and c3 rests: 1 card, not 2.
    const cards = activeCards(snap.cards);
    const coming = heldBackDueTomorrow(cards, snap.tests, snap.firstReviewAt, notesTodayOf(snap, now), now);
    expect(nextDueLine(cards, now, coming)).toBe('Next: 1 card tomorrow.');
    const tomorrow = startOfLocalDayOffset(T0, 1);
    snap = await loadSnapshot(db, tomorrow);
    d = dueOf(snap, tomorrow);
    expect(d.due).toEqual(['c2']);
    expect(d.resting).toEqual(['c3']);
  });
});

describe('b. 5 blanks, the test in 2 days: the share wins', () => {
  it('share ⌈5/2⌉ = 3: due [c1,c2,c3], held back {c4,c5}, Study 2 early; the next day c4 and c5 are due; on test day no rest line', async () => {
    const { db, deck } = await clozeDeck(5, 2);
    let snap = await loadSnapshot(db, T0);
    const d = dueOf(snap, T0);
    expect(d.due).toEqual(['c1', 'c2', 'c3']);
    expect(d.heldBack).toEqual(['c4', 'c5']);
    expect(d.resting).toEqual([]);
    const share = d.res.shares.get(deck.id)!;
    expect([share.share, share.shown, share.unseen, share.daysLeft]).toEqual([3, 3, 5, 2]);
    // Study N early: due with study-ahead (every blank) minus due without.
    const early = dueOf(snap, T0, { early: true });
    expect(early.due).toEqual(['c1', 'c2', 'c3', 'c4', 'c5']);
    expect(studyEarlyCount(early.res.due.length - d.res.due.length, snap.tests.get(deck.id)!.date, T0)).toBe(2);
    // Good on the three, then the next day.
    let now = T0;
    for (const name of d.due) {
      snap = await loadSnapshot(db, now);
      await rateByName(db, snap, name, Rating.Good, now);
      now = new Date(now.getTime() + 10 * SEC);
    }
    const day1 = startOfLocalDayOffset(T0, 1);
    snap = await loadSnapshot(db, day1);
    const d1 = dueOf(snap, day1);
    expect(d1.due).toEqual(['c4', 'c5']);
    const testDate = snap.tests.get(deck.id)!.date;
    expect(planLine(d1.res.shares.get(deck.id)!, testDate, day1)).toBe('2 not studied yet, all due today');
    // Test day: c4 and c5 were seen the day before; nothing unseen, so no plan line (and no rest line exists).
    let t = day1;
    for (const name of d1.due) {
      snap = await loadSnapshot(db, t);
      await rateByName(db, snap, name, Rating.Good, t);
      t = new Date(t.getTime() + 10 * SEC);
    }
    const day2 = startOfLocalDayOffset(T0, 2);
    snap = await loadSnapshot(db, day2);
    expect(planLine(dueOf(snap, day2).res.shares.get(deck.id) ?? null, testDate, day2)).toBeNull();
  });
});

describe('c. the same note and a Basic card written after it', () => {
  it('due [c1, Basic, c2]: the fill card goes after the deck’s other new cards', async () => {
    const { db } = await clozeDeck(5, 2, { basicAfter: true });
    const snap = await loadSnapshot(db, T0);
    // 6 unseen ÷ 2 days = 3: c1 and Basic in the first pass, c2 takes the slot left.
    const d = dueOf(snap, T0);
    expect(d.due).toEqual(['c1', 'Basic', 'c2']);
    expect(d.heldBack).toEqual(['c3', 'c4', 'c5']);
  });
});

describe('d. the old red case: the share now shows more than one card of a note', () => {
  it('a 5-blank note with the test in 3 days: shown goes from 1 (D141) to ⌈5/3⌉ = 2', async () => {
    const { db, deck } = await clozeDeck(5, 3);
    const snap = await loadSnapshot(db, T0);
    const share = dueOf(snap, T0).res.shares.get(deck.id)!;
    expect([share.share, share.shown]).toEqual([2, 2]);
    expect(dueOf(snap, T0).due).toEqual(['c1', 'c2']);
  });
  it('D153’s own case, a 10-card note (above the cap, so only through storage) with the test in 5 days: shown 2, not 1', async () => {
    const s = await scheduler();
    const db = await fresh();
    const deck = await putDeck(db);
    // The parser refuses 10 blanks; computeDue doesn't read fronts, so the cards are written directly.
    await db.notes.add({ id: 'big', deckId: deck.id, kind: 'cloze', front: front(10), back: '', createdAt: at(-MIN) });
    await db.cards.bulkAdd(
      Array.from({ length: 10 }, (_, i) => {
        const id = i === 0 ? 'big' : `big-${i + 1}`;
        return { ...newCardFields(s, id, at(-MIN)), id, deckId: deck.id, noteId: 'big', slot: `c${i + 1}` as const, createdAt: new Date(at(-MIN).getTime() + i) };
      }),
    );
    await db.tests.put({ deckId: deck.id, date: addDaysToKey(localDayKey(T0), 5) });
    const res = computeDue({ cards: await db.cards.toArray(), tests: new Map([[deck.id, (await db.tests.get(deck.id))!]]), firstReviewAt: new Map(), notesToday: new Set(), now: T0 });
    expect(res.shares.get(deck.id)!.shown).toBe(2);
    expect(res.due.map((c) => c.slot)).toEqual(['c1', 'c2']);
  });
});

describe('e. Review siblings: the most overdue shows, the others rest; a Relearning sibling always shows', () => {
  it('overdue 2 d, 1 d and 1 d − 1 h: c1 shows, c2 and c3 rest; Again on c2 earlier makes it Relearning: it shows too', async () => {
    const s = await scheduler();
    const db = await fresh();
    const deck = await putDeck(db);
    await saveCards(db, s, [{ id: 'note', deckId: deck.id, front: front(3), back: '', cloze: true }], at(-40 * DAY));
    // Good on a new card always waits the same time: each Good is timed to come due when wanted.
    const probe = newCardFields(s, 'probe', at(-30 * DAY));
    const wait = reviewCard(s, probe, Rating.Good, at(-30 * DAY)).card.dueAt.getTime() - at(-30 * DAY).getTime();
    let snap = await loadSnapshot(db, at(-30 * DAY));
    await rateByName(db, snap, 'c1', Rating.Good, new Date(at(-2 * DAY).getTime() - wait));
    snap = await loadSnapshot(db, at(-20 * DAY));
    await rateByName(db, snap, 'c2', Rating.Good, new Date(at(-1 * DAY).getTime() - wait));
    snap = await loadSnapshot(db, at(-20 * DAY));
    await rateByName(db, snap, 'c3', Rating.Good, new Date(at(-1 * DAY + 60 * MIN).getTime() - wait));
    snap = await loadSnapshot(db, T0);
    let d = dueOf(snap, T0);
    expect(d.due).toEqual(['c1']);
    expect(d.resting).toEqual(['c2', 'c3']);
    // c2 forgotten earlier today (before c1 came up): it's Relearning, so it always shows; c3 still rests.
    snap = await loadSnapshot(db, at(-2 * MIN));
    await rateByName(db, snap, 'c2', Rating.Again, at(-2 * MIN));
    const t = at(MIN);
    snap = await loadSnapshot(db, t);
    d = dueOf(snap, t);
    expect(d.due).toEqual(['c2']);
    expect(d.resting).toEqual(['c1', 'c3']);
  });
});

describe('f. Skip and Set aside', () => {
  it('skipping fill card c2 doesn’t pull c3 in; setting c1 aside lets c2 claim the note', async () => {
    const { db, deck } = await clozeDeck(3, 2);
    let snap = await loadSnapshot(db, T0);
    // ⌈3/2⌉ = 2: c1, then c2 in the slot left; c3 is held back.
    const d = dueOf(snap, T0);
    expect(d.due).toEqual(['c1', 'c2']);
    expect(d.heldBack).toEqual(['c3']);
    const c2 = snap.cards.find((c) => c.slot === 'c2')!;
    expect(dueOf(snap, T0, { skipped: new Set([c2.id]) }).due).toEqual(['c1']);
    const c1 = snap.cards.find((c) => c.slot === 'c1')!;
    await setAside(db, c1.id, T0);
    snap = await loadSnapshot(db, T0);
    const after = dueOf(snap, T0);
    // 2 active unseen ÷ 2 days = 1: c2 claims the note; c3 is held back.
    expect(after.due).toEqual(['c2']);
    expect(after.heldBack).toEqual(['c3']);
    expect(after.res.shares.get(deck.id)!.shown).toBe(1);
  });
});

describe('g. the XP bonus with three Review siblings', () => {
  it('all three due at the day’s first review, one reviewed: the bonus is earned (the other two were resting)', async () => {
    const s = await scheduler();
    const db = await fresh();
    const deck = await putDeck(db);
    await saveCards(db, s, [{ id: 'note', deckId: deck.id, front: front(3), back: '', cloze: true }], at(-40 * DAY));
    let snap: Snapshot;
    for (const [i, name] of ['c1', 'c2', 'c3'].entries()) {
      snap = await loadSnapshot(db, at(-30 * DAY));
      await rateByName(db, snap, name, Rating.Good, at(-30 * DAY + i * DAY));
    }
    snap = await loadSnapshot(db, T0);
    expect(dueOf(snap, T0).due).toHaveLength(1);
    await rateByName(db, snap, dueOf(snap, T0).due[0], Rating.Good, T0);
    const cards = await db.cards.toArray();
    const reviews = await db.reviews.toArray();
    const c1 = cards.find((c) => c.slot === 'c1')!;
    // At the day's first review all three were due; c2 and c3 rested behind c1 (reviewed that day), so only c1 waited.
    expect(waitingAt(cards, reviews, T0)).toEqual([c1.id]);
    expect(bonusDays(cards, reviews).has(localDayKey(T0))).toBe(true);
  });
});

describe('h. the fit check on (b)', () => {
  it('5 cards × 20 s ÷ 2 days = 50 s → 1 minute; shown 3 = the share', async () => {
    const { db, deck } = await clozeDeck(5, 2);
    const snap = await loadSnapshot(db, T0);
    const fit = fitCheck([{ deckId: deck.id, cardCount: snap.cards.length, test: snap.tests.get(deck.id) }], 15, T0);
    expect(fit.decks[0].seconds).toBe(50);
    expect(fit.decks[0].minutes).toBe(1);
    const share = dueOf(snap, T0).res.shares.get(deck.id)!;
    expect(share.shown).toBe(share.share);
    expect(share.shown).toBe(3);
  });
});

describe('i. rewording a blank changes no schedule', () => {
  it('c2’s words change: computeDue’s output and every card byte-identical', async () => {
    const { s, db } = await clozeDeck(3);
    let snap = await loadSnapshot(db, T0);
    await rateByName(db, snap, 'c1', Rating.Good, T0);
    const t = at(MIN);
    snap = await loadSnapshot(db, t);
    const before = JSON.stringify(await db.cards.toArray());
    const dueBefore = JSON.stringify(dueOf(snap, t).res.due.map((c) => c.id));
    await saveNoteText(db, s, 'note', { front: front(3).replace('{{c2::c2}}', '{{c2::second}}'), back: '' }, t);
    expect(JSON.stringify(await db.cards.toArray())).toBe(before);
    snap = await loadSnapshot(db, t);
    expect(JSON.stringify(dueOf(snap, t).res.due.map((c) => c.id))).toBe(dueBefore);
    expect(faceOf(snap.notesById.get('note')!, 'c2').answer).toBe('second');
    for (const c of await db.cards.toArray()) for (const k of SCHED_KEYS) expect(JSON.stringify(c[k])).toBe(JSON.stringify(JSON.parse(before).find((x: Card) => x.id === c.id)[k]));
  });
});

describe('j. Reverse regression', () => {
  it('a Both directions note with the test tomorrow: both directions due today, "2 not studied yet, all due today"', async () => {
    const s = await scheduler();
    const db = await fresh();
    const deck = await putDeck(db);
    await saveCards(db, s, [{ id: 'r', deckId: deck.id, front: 'F', back: 'R', both: true }], at(-MIN));
    await db.tests.put({ deckId: deck.id, date: addDaysToKey(localDayKey(T0), 1) });
    const snap = await loadSnapshot(db, T0);
    const d = dueOf(snap, T0);
    expect(d.res.due.map((c) => c.slot)).toEqual(['fwd', 'rev']);
    expect(planLine(d.res.shares.get(deck.id)!, snap.tests.get(deck.id)!.date, T0)).toBe('2 not studied yet, all due today');
  });
});

describe('k. the cap', () => {
  it('a 5th blank is accepted, a 6th refused, by the parser and by Make blank', () => {
    expect(blanksOf(front(5)).problem).toBeNull();
    const six = blanksOf(front(6));
    expect(six.problem?.kind).toBe('cap');
    expect(six.problem?.n).toBe(6);
    const four = front(4) + ' last';
    const v = four.length;
    const fifth = makeBlank({ value: four, start: v - 4, end: v });
    expect(fifth.ok).toBe(true);
    if (!fifth.ok) return;
    expect(blanksOf(fifth.edit.value).blanks).toHaveLength(5);
    const more = `${fifth.edit.value} again`;
    expect(makeBlank({ value: more, start: more.length - 5, end: more.length })).toEqual({ ok: false, reason: 'cap' });
  });
});

describe('l. LS-20B F1: Done’s Next leaves out a sibling due tomorrow that rests then', () => {
  it('a Reverse note due tomorrow 09:00 and 10:00 and a Basic due 11:00: "Next: 2 cards tomorrow."; at 12:00 tomorrow 2 due, rev resting', async () => {
    const s = await scheduler();
    const db = await fresh();
    const deck = await putDeck(db);
    await saveCards(db, s, [{ id: 'r', deckId: deck.id, front: 'F', back: 'R', both: true }], at(-40 * DAY));
    await saveCards(db, s, [{ id: 'b', deckId: deck.id, front: 'Basic', back: 'b' }], at(-40 * DAY + MIN));
    // Good on a new card always waits the same time (test e's probe): each Good is timed to come due when wanted.
    const probe = newCardFields(s, 'probe', at(-30 * DAY));
    const wait = reviewCard(s, probe, Rating.Good, at(-30 * DAY)).card.dueAt.getTime() - at(-30 * DAY).getTime();
    // Tomorrow 09:00, 10:00 and 11:00 in New York (T0 is 10:00 today).
    const tomorrowAt = (h: number) => new Date(startOfLocalDayOffset(T0, 1).getTime() + h * 60 * MIN);
    const cards = await db.cards.toArray();
    const fwd = cards.find((c) => c.noteId === 'r' && c.slot === 'fwd')!;
    const rev = cards.find((c) => c.noteId === 'r' && c.slot === 'rev')!;
    const basic = cards.find((c) => c.noteId === 'b')!;
    for (const [card, h] of [
      [fwd, 9],
      [rev, 10],
      [basic, 11],
    ] as const) {
      const r = await saveRating(db, s, snapshotOf(card), Rating.Good, new Date(tomorrowAt(h).getTime() - wait));
      expect(r.status).toBe('saved');
      if (r.status === 'saved') expect(r.card.dueAt.getTime()).toBe(tomorrowAt(h).getTime());
    }
    // Done after a session at T0 (nothing was due today): two cards tomorrow, since rev rests behind fwd then.
    const now = at(MIN);
    let snap = await loadSnapshot(db, now);
    const scope = activeCards(snap.cards);
    expect(computeDue({ cards: scope, tests: snap.tests, firstReviewAt: snap.firstReviewAt, notesToday: notesTodayOf(snap, now), now }).due).toEqual([]);
    const coming = heldBackDueTomorrow(scope, snap.tests, snap.firstReviewAt, notesTodayOf(snap, now), now);
    expect(nextDueLine(scope, now, coming)).toBe('Next: 2 cards tomorrow.');
    // Tomorrow at 12:00, nothing reviewed that day yet: fwd and the Basic card show, rev rests.
    const noon = tomorrowAt(12);
    snap = await loadSnapshot(db, noon);
    const d = computeDue({ cards: activeCards(snap.cards), tests: snap.tests, firstReviewAt: new Map(), notesToday: new Set(), now: noon });
    expect(d.due.map((c) => c.id)).toEqual([fwd.id, basic.id]);
    expect([...d.resting]).toEqual([rev.id]);
  });
});

// CR-20B F1 = LS-20C F1 (D156(1)): a card due tomorrow that rests then is left out only when the sibling that takes its
// note tomorrow is itself counted for tomorrow. A sibling due later today (or skipped today) isn't counted, so the
// resting card counts in its place: tomorrow shows one card of that note either way.
const todayAt = (h: number) => new Date(startOfLocalDayOffset(T0, 0).getTime() + h * 60 * MIN);
const tomorrowAt = (h: number) => new Date(startOfLocalDayOffset(T0, 1).getTime() + h * 60 * MIN);

/**
 * A Both directions note ('r') and, with `basic`, a Basic card ('b'), written 40 days before T0. Each card given a time
 * is rated Good once, before today, timed so it comes due exactly then (test e's probe); `basic: 'new'` leaves it New.
 */
async function dueFixture(dues: { fwd: Date; rev: Date; basic?: Date | 'new' }) {
  const s = await scheduler();
  const db = await fresh();
  const deck = await putDeck(db);
  await saveCards(db, s, [{ id: 'r', deckId: deck.id, front: 'F', back: 'R', both: true }], at(-40 * DAY));
  if (dues.basic) await saveCards(db, s, [{ id: 'b', deckId: deck.id, front: 'Basic', back: 'b' }], at(-40 * DAY + MIN));
  const probe = newCardFields(s, 'probe', at(-30 * DAY));
  const wait = reviewCard(s, probe, Rating.Good, at(-30 * DAY)).card.dueAt.getTime() - at(-30 * DAY).getTime();
  const cards = await db.cards.toArray();
  const fwd = cards.find((c) => c.noteId === 'r' && c.slot === 'fwd')!;
  const rev = cards.find((c) => c.noteId === 'r' && c.slot === 'rev')!;
  const basic = cards.find((c) => c.noteId === 'b');
  const timed: [Card, Date][] = [
    [fwd, dues.fwd],
    [rev, dues.rev],
  ];
  if (basic && dues.basic instanceof Date) timed.push([basic, dues.basic]);
  for (const [card, when] of timed) {
    const ratedAt = new Date(when.getTime() - wait);
    expect(ratedAt.getTime()).toBeLessThan(startOfLocalDayOffset(T0, 0).getTime()); // nothing reviewed today
    const r = await saveRating(db, s, snapshotOf(card), Rating.Good, ratedAt);
    expect(r.status).toBe('saved');
    if (r.status === 'saved') expect(r.card.dueAt.getTime()).toBe(when.getTime());
  }
  return { s, db, fwd, rev, basic };
}

/** Done's Next line as Review.tsx draws it, at `now`. */
async function doneNext(db: NigiriDb, now: Date) {
  const snap = await loadSnapshot(db, now);
  const scope = activeCards(snap.cards);
  return nextDueLine(scope, now, heldBackDueTomorrow(scope, snap.tests, snap.firstReviewAt, notesTodayOf(snap, now), now));
}

/** What tomorrow at `h`:00 shows, with what's in the database then (nothing reviewed that day yet). */
async function tomorrowDue(db: NigiriDb, h: number) {
  const when = tomorrowAt(h);
  const snap = await loadSnapshot(db, when);
  const d = computeDue({ cards: activeCards(snap.cards), tests: snap.tests, firstReviewAt: snap.firstReviewAt, notesToday: notesTodayOf(snap, when), now: when });
  return { due: d.due.map((c) => c.id), resting: [...d.resting] };
}

describe('m. CR-20B F1: a sibling due later today or skipped today leaves its resting sibling counted for tomorrow', () => {
  it('m1: fwd due today 18:00, rev tomorrow 10:00, Basic tomorrow 11:00: "Next: 2 cards tomorrow."; tomorrow shows 2 either way', async () => {
    const { s, db, fwd, rev, basic } = await dueFixture({ fwd: todayAt(18), rev: tomorrowAt(10), basic: tomorrowAt(11) });
    expect(await doneNext(db, at(MIN))).toBe('Next: 2 cards tomorrow.');
    // Nothing more studied today: tomorrow fwd (overdue) takes the note, rev rests.
    expect(await tomorrowDue(db, 12)).toEqual({ due: [fwd.id, basic!.id], resting: [rev.id] });
    // fwd rated Good at 18:00 today: it waits days, and tomorrow rev shows instead.
    const snap = await loadSnapshot(db, todayAt(18));
    const r = await saveRating(db, s, snapshotOf(snap.cards.find((c) => c.id === fwd.id)!), Rating.Good, todayAt(18));
    expect(r.status).toBe('saved');
    if (r.status === 'saved') expect(r.card.dueAt.getTime()).toBeGreaterThan(startOfLocalDayOffset(T0, 2).getTime());
    expect(await doneNext(db, new Date(todayAt(18).getTime() + MIN))).toBe('Next: 2 cards tomorrow.');
    expect(await tomorrowDue(db, 12)).toEqual({ due: [rev.id, basic!.id], resting: [] });
  });

  it('m2: fwd due today 22:00, rev tomorrow 09:00, Done at 10:00, no other cards: "Next: 1 card tomorrow."', async () => {
    const { db, fwd, rev } = await dueFixture({ fwd: todayAt(22), rev: tomorrowAt(9) });
    expect(await doneNext(db, T0)).toBe('Next: 1 card tomorrow.');
    expect(await tomorrowDue(db, 12)).toEqual({ due: [fwd.id], resting: [rev.id] });
  });

  it('m3: fwd due today 09:30 and skipped in the session (a Basic card rated), rev tomorrow 09:00: "Next: 1 card tomorrow."', async () => {
    const { s, db, fwd, rev, basic } = await dueFixture({ fwd: todayAt(9.5), rev: tomorrowAt(9), basic: 'new' });
    let snap = await loadSnapshot(db, T0);
    const skipped = new Set([fwd.id]);
    const queue = computeDue({ cards: activeCards(snap.cards), tests: snap.tests, firstReviewAt: snap.firstReviewAt, notesToday: notesTodayOf(snap, T0), now: T0 });
    expect(queue.due.map((c) => c.id)).toEqual([fwd.id, basic!.id]);
    expect(withoutSkipped(queue.due, skipped).map((c) => c.id)).toEqual([basic!.id]);
    const r = await saveRating(db, s, snapshotOf(snap.cards.find((c) => c.id === basic!.id)!), Rating.Good, T0);
    expect(r.status).toBe('saved');
    if (r.status === 'saved') expect(r.card.dueAt.getTime()).toBeGreaterThan(startOfLocalDayOffset(T0, 2).getTime());
    // Done: fwd is still due today but skipped, so nothing is left; rev stands for the note tomorrow.
    const now = at(MIN);
    snap = await loadSnapshot(db, now);
    const left = computeDue({ cards: activeCards(snap.cards), tests: snap.tests, firstReviewAt: snap.firstReviewAt, notesToday: notesTodayOf(snap, now), now });
    expect(withoutSkipped(left.due, skipped)).toEqual([]);
    expect(await doneNext(db, now)).toBe('Next: 1 card tomorrow.');
    expect(await tomorrowDue(db, 12)).toEqual({ due: [fwd.id], resting: [rev.id] });
  });

  // R-D2 §0 R16 (LS-20D, test T8): a note whose card shown tomorrow is due today (so not counted for tomorrow) and that
  // has two or more resting cards due tomorrow counts once: the first of them in session order stands for the note.
  it('m4: 3-blank Cloze c1 today 18:00, c2 tomorrow 09:00, c3 tomorrow 10:00, Basic tomorrow 11:00: "Next: 2 cards tomorrow."; still 2 after c1 Good at 18:00', async () => {
    const { s, db, c1, c2, c3, basic } = await clozeDueFixture({ c1: todayAt(18), c2: tomorrowAt(9), c3: tomorrowAt(10), basic: tomorrowAt(11) });
    expect(await doneNext(db, at(MIN))).toBe('Next: 2 cards tomorrow.');
    // Nothing more studied today: tomorrow c1 (overdue) takes the note, c2 and c3 rest.
    expect(await tomorrowDue(db, 12)).toEqual({ due: [c1.id, basic.id], resting: [c2.id, c3.id] });
    // c1 rated Good at 18:00 today: it waits days, and tomorrow c2 shows, c3 rests.
    const snap = await loadSnapshot(db, todayAt(18));
    const r = await saveRating(db, s, snapshotOf(snap.cards.find((c) => c.id === c1.id)!), Rating.Good, todayAt(18));
    expect(r.status).toBe('saved');
    if (r.status === 'saved') expect(r.card.dueAt.getTime()).toBeGreaterThan(startOfLocalDayOffset(T0, 2).getTime());
    expect(await doneNext(db, new Date(todayAt(18).getTime() + MIN))).toBe('Next: 2 cards tomorrow.');
    expect(await tomorrowDue(db, 12)).toEqual({ due: [c2.id, basic.id], resting: [c3.id] });
  });
});

/**
 * R16's fixture: a 3-blank Cloze note ('z', blanks c1–c3) and a Basic card ('b'), written 40 days before T0. Each card is
 * rated Good once, before today, timed so it comes due exactly at its given time (test e's probe), as dueFixture does.
 */
async function clozeDueFixture(dues: { c1: Date; c2: Date; c3: Date; basic: Date }) {
  const s = await scheduler();
  const db = await fresh();
  const deck = await putDeck(db);
  await saveCards(db, s, [{ id: 'z', deckId: deck.id, front: front(3), back: '', cloze: true }], at(-40 * DAY));
  await saveCards(db, s, [{ id: 'b', deckId: deck.id, front: 'Basic', back: 'b' }], at(-40 * DAY + MIN));
  const probe = newCardFields(s, 'probe', at(-30 * DAY));
  const wait = reviewCard(s, probe, Rating.Good, at(-30 * DAY)).card.dueAt.getTime() - at(-30 * DAY).getTime();
  const cards = await db.cards.toArray();
  const blank = (slot: string) => cards.find((c) => c.noteId === 'z' && c.slot === slot)!;
  const c1 = blank('c1');
  const c2 = blank('c2');
  const c3 = blank('c3');
  const basic = cards.find((c) => c.noteId === 'b')!;
  for (const [card, when] of [
    [c1, dues.c1],
    [c2, dues.c2],
    [c3, dues.c3],
    [basic, dues.basic],
  ] as const) {
    const ratedAt = new Date(when.getTime() - wait);
    expect(ratedAt.getTime()).toBeLessThan(startOfLocalDayOffset(T0, 0).getTime()); // nothing reviewed today
    const r = await saveRating(db, s, snapshotOf(card), Rating.Good, ratedAt);
    expect(r.status).toBe('saved');
    if (r.status === 'saved') expect(r.card.dueAt.getTime()).toBe(when.getTime());
  }
  return { s, db, c1, c2, c3, basic };
}
