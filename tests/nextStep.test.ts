// R-H "every screen leads to the next useful step" (D189–D195; mockups/r-h-plan.md §5.6): Add card's "Review N cards",
// Today's Continue number, the Stats lists' practice pool and lines, the Progress calendar sentence and the "Where your
// cards are now" tile. Vitest, fake-indexeddb and the real pinned ts-fsrs; T0 = 2026-11-09T15:00Z (10:00 on Monday
// 9 November in New York).
import { afterEach, describe, expect, it } from 'vitest';
import { Rating } from 'ts-fsrs';
import type { Card, NigiriDb } from '../src/lib/db';
import { NBSP } from '../src/lib/copy';
import { deckDue, deckRowsOf, dueAfterSave, stageParts, stageRowsOf } from '../src/lib/deckRows';
import { deckPracticePool, practicePool } from '../src/lib/practice';
import { nigiToday } from '../src/lib/onboarding';
import { calendarLine, firstStudiedDay } from '../src/lib/progress';
import { activeCards, computeDue, leftCount } from '../src/lib/queue';
import { addCard, saveRating, saveTest, setAside, snapshotOf, type RatingResult } from '../src/lib/saves';
import { createScheduler, newCardFields, reviewCard, type Grade, type Revlog } from '../src/lib/scheduler';
import { ALL_DECKS, continueOf, type SessionRecord } from '../src/lib/session';
import { loadSnapshot, notesTodayOf } from '../src/lib/snapshot';
import { deckStats, readDeckHistory } from '../src/lib/stats';
import { missedLastTime, stageOf } from '../src/lib/stages';
import { addDaysToKey, localDayKey } from '../src/lib/time';
import { continueLine, continueParts, studyCount } from '../src/lib/today';
import { MISSED_SUB, comeBackLine, dueLine, listCount, listMeaning, practiceRowLabel, practiceSub } from '../src/stats/copy';
import { at, DAY, freshDb, MIN, putDeck, scheduler, SEC, T0 } from './helpers';

const open: NigiriDb[] = [];
async function db(): Promise<NigiriDb> {
  const d = await freshDb();
  open.push(d);
  return d;
}
afterEach(() => {
  while (open.length) open.pop()!.close();
});

type Saved = Extract<RatingResult, { status: 'saved' }>;
function saved(r: RatingResult): Saved {
  if (r.status !== 'saved') throw new Error('expected a saved rating');
  return r;
}

/** A Basic card saved through Add card's own save, `made` ago. */
async function write(d: NigiriDb, deckId: string, front: string, made: Date, extra: { both?: boolean } = {}) {
  return addCard(d, await scheduler(), { deckId, front, back: `${front} back`, ...extra }, made);
}

/** Rates a stored card as Review would (one review and the card's new state, saved together). */
async function rateStored(d: NigiriDb, id: string, grade: Grade, when: Date): Promise<Card> {
  const card = (await d.cards.get(id))!;
  return saved(await saveRating(d, await scheduler(), snapshotOf(card), grade, when)).card;
}

/** A Mature card: Good a month ago, then Good the moment it came due (a gap of about 26 days, D130). */
async function mature(d: NigiriDb, deckId: string, front: string): Promise<Card> {
  const { card } = await write(d, deckId, front, at(-40 * DAY));
  const first = await rateStored(d, card.id, Rating.Good, at(-30 * DAY));
  const second = await rateStored(d, card.id, Rating.Good, first.dueAt);
  expect(stageOf(second)).toBe('mature');
  return second;
}

describe('R-H O2: the practice pool (D193, LS-H1 Q1)', () => {
  it('S1: a Young round is the Young list minus every card due now; set aside, due, learning, new and other decks stay out; a resting card can be practised', async () => {
    const d = await db();
    const bio = await putDeck(d, 'Biology');
    const chem = await putDeck(d, 'Chemistry', 'yellow');
    // Young, not due (Good yesterday waits about 4.8 days).
    const y1 = (await write(d, bio.id, 'Y1', at(-3 * DAY))).card;
    await rateStored(d, y1.id, Rating.Good, at(-DAY));
    // Young, due now (Good 5 days ago).
    const y2 = (await write(d, bio.id, 'Y2', at(-9 * DAY))).card;
    await rateStored(d, y2.id, Rating.Good, at(-5 * DAY));
    // Young, set aside.
    const y3 = (await write(d, bio.id, 'Y3', at(-3 * DAY))).card;
    await rateStored(d, y3.id, Rating.Good, at(-DAY));
    await setAside(d, y3.id, at(-MIN));
    // A Both directions note, both cards Young and due: the forward card is due, the reverse card rests today (D141).
    const both = await write(d, bio.id, 'Y4', at(-9 * DAY), { both: true });
    const [fwd, rev] = both.cards;
    await rateStored(d, fwd.id, Rating.Good, at(-6 * DAY));
    await rateStored(d, rev.id, Rating.Good, at(-6 * DAY + SEC));
    // Mature, not due.
    const m1 = await mature(d, bio.id, 'M1');
    // Learning, back in 30 s; and a new card.
    const l1 = (await write(d, bio.id, 'L1', at(-DAY))).card;
    await rateStored(d, l1.id, Rating.Again, at(-30 * SEC));
    const n1 = (await write(d, bio.id, 'N1', at(-DAY))).card;
    // Another deck's Young card.
    const other = (await write(d, chem.id, 'Other', at(-3 * DAY))).card;
    await rateStored(d, other.id, Rating.Good, at(-DAY));

    const snap = await loadSnapshot(d, T0);
    const due = deckDue(snap, bio.id, T0);
    expect(due.dueIds.has(y2.id)).toBe(true);
    expect(due.dueIds.has(fwd.id)).toBe(true);
    expect(due.dueIds.has(rev.id)).toBe(false);
    expect(due.resting.has(rev.id)).toBe(true);
    expect(due.dueIds.has(n1.id)).toBe(true);
    const bioCards = snap.cards.filter((c) => c.deckId === bio.id);
    const ids = (cards: Card[]) => cards.map((c) => c.id).sort();
    expect(ids(practicePool('young', bioCards, due.dueIds))).toEqual([y1.id, rev.id].sort());
    expect(ids(practicePool('mature', bioCards, due.dueIds))).toEqual([m1.id]);
    // The round's own read gives the same pool, from the group (not a list of ids).
    expect(ids(deckPracticePool(snap, bio.id, 'young', T0))).toEqual([y1.id, rev.id].sort());
    // It equals the Stats list (same stageOf, set-aside filter) minus the cards due now.
    const history = await readDeckHistory(d, bio.id);
    const stats = deckStats(history.cards, history.reviews, T0, history.notes);
    expect(stats.lists.young.filter((id) => !due.dueIds.has(id)).sort()).toEqual([y1.id, rev.id].sort());
    expect(stats.lists.mature.filter((id) => !due.dueIds.has(id))).toEqual([m1.id]);
    // A card that comes due drops out when the pool is read again (Practice again, a reload).
    const later = at(5 * DAY);
    expect(deckPracticePool(await loadSnapshot(d, later), bio.id, 'young', later).some((c) => c.id === y1.id)).toBe(false);
  });

  it('with 1-minute steps, Learning, Relearning and Missed cards are always due within 90 s of their last answer (so no practice there)', async () => {
    const s = await createScheduler();
    // D196(5) (LS-H2 F2): a 32-bit linear congruential generator, exact at every step (Math.imul, then unsigned).
    let seed = 7;
    const rand = () => {
      seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
      return seed / 4294967296;
    };
    // Each way into a 1-minute step is counted on its own, so none of them can go untested.
    const seen = { learningAgain: 0, learningHard: 0, relearningAgain: 0, relearningHard: 0 };
    let checked = 0;
    for (let walk = 0; walk < 200; walk++) {
      let card: Card = { ...newCardFields(s, `c${walk}`, T0), id: `c${walk}`, deckId: 'd', noteId: `c${walk}`, slot: 'fwd', createdAt: T0 };
      const log: Revlog[] = [];
      let t = T0.getTime();
      for (let step = 0; step < 10; step++) {
        // Answered on time or up to 3 days late.
        t = Math.max(t + SEC, card.dueAt.getTime()) + Math.floor(rand() * 3 * DAY * (rand() < 0.5 ? 0 : 1));
        const grade = (1 + Math.floor(rand() * 4)) as Grade;
        const res = reviewCard(s, card, grade, new Date(t));
        card = { ...card, ...res.card };
        log.push(res.revlog);
        const stage = stageOf(card);
        const wait = card.dueAt.getTime() - t;
        // Missed last time (D148) is exactly "the latest answer was Again", and every Again is a 1-minute step.
        expect(missedLastTime(card, log)).toBe(grade === Rating.Again);
        if (grade === Rating.Again) {
          expect(['learning', 'relearning']).toContain(stage);
          expect(wait).toBe(60 * SEC);
        }
        if (stage === 'learning' || stage === 'relearning') {
          expect(wait).toBeLessThanOrEqual(90 * SEC);
          checked += 1;
          if (grade === Rating.Again) seen[`${stage}Again`] += 1;
          if (grade === Rating.Hard) {
            // The library's built-in Hard step on a card still in its steps: 1.5 x 1 minute.
            expect(wait).toBe(90 * SEC);
            seen[`${stage}Hard`] += 1;
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
    expect(seen.learningAgain).toBeGreaterThanOrEqual(20);
    expect(seen.learningHard).toBeGreaterThanOrEqual(20);
    expect(seen.relearningAgain).toBeGreaterThanOrEqual(20);
    expect(seen.relearningHard).toBeGreaterThanOrEqual(20);
  });

  it('the list lines: the practice row, the due line and the come-back line', () => {
    expect(practiceRowLabel(9)).toBe(`Practice 9${NBSP}cards`);
    expect(practiceRowLabel(1)).toBe(`Practice 1${NBSP}card`);
    expect(practiceSub(9)).toBe("Earns no XP and doesn't change when they come back.");
    expect(practiceSub(1)).toBe("Earns no XP and doesn't change when it comes back.");
    expect(dueLine(2, 12, false)).toBe('2 of these are due now.');
    expect(dueLine(1, 12, false)).toBe('1 of these is due now.');
    expect(dueLine(3, 3, false)).toBe('All 3 are due now.');
    expect(dueLine(2, 12, true)).toBe('2 of these are due now, so practice leaves them out.');
    expect(dueLine(1, 12, true)).toBe('1 of these is due now, so practice leaves it out.');
    // Every card due: no practice row, so the sentence doesn't mention it.
    expect(dueLine(3, 3, true)).toBe('All 3 are due now.');
    // D196(4) (UI-CRIT-H1 3): the words agree with a list of one or two.
    expect(dueLine(1, 1, false)).toBe("It's due now.");
    expect(dueLine(1, 1, true)).toBe("It's due now.");
    expect(dueLine(2, 2, false)).toBe('Both are due now.');
    expect(dueLine(2, 2, true)).toBe('Both are due now.');
    expect(dueLine(3, 3, false)).toBe('All 3 are due now.');
    expect(dueLine(1, 2, true)).toBe('1 of these is due now, so practice leaves it out.');
    expect(dueLine(1, 2, false)).toBe('1 of these is due now.');
    expect(comeBackLine('missed', 3)).toBe('These come back in Review.');
    expect(comeBackLine('missed', 2)).toBe('These come back in Review.');
    expect(comeBackLine('missed', 1)).toBe('It comes back in Review.');
    expect(comeBackLine('learning', 2)).toBe('These come back in Review.');
    expect(comeBackLine('learning', 1)).toBe('It comes back in Review.');
    expect(comeBackLine('relearning', 1)).toBe('It comes back in Review.');
    expect(comeBackLine('new', 3)).toBe('New cards start in Review.');
    expect(comeBackLine('new', 1)).toBe('New cards start in Review.');
    expect(comeBackLine('young', 1)).toBeNull();
    expect(comeBackLine('mature', 2)).toBeNull();
    expect(comeBackLine('due', 1)).toBeNull();
    expect(comeBackLine('setAside', 1)).toBeNull();
  });

  it('the list meaning agrees with a list of one: Missed "…you reviewed it.", Set aside "It doesn’t come up in reviews." (D197)', () => {
    expect(listMeaning('missed', 1)).toBe('You chose Again the last time you reviewed it.');
    expect(listMeaning('missed', 2)).toBe('You chose Again the last time you reviewed these.');
    expect(listMeaning('missed', 3)).toBe('You chose Again the last time you reviewed these.');
    expect(listMeaning('setAside', 1)).toBe("It doesn't come up in reviews.");
    expect(listMeaning('setAside', 2)).toBe("They don't come up in reviews.");
    // The sentence as the list page reads it.
    expect(`${listCount(1, 'Biology')} ${listMeaning('missed', 1)}`).toBe(`1${NBSP}card in Biology. You chose Again the last time you reviewed it.`);
    expect(`${listCount(1, 'Biology')} ${listMeaning('setAside', 1)}`).toBe(`1${NBSP}card in Biology. It doesn't come up in reviews.`);
    // The Stats page's own Missed row is about the group: always "these".
    expect(MISSED_SUB).toBe('You chose Again the last time you reviewed these.');
    // The stage lists' legend lines don't change with the count.
    expect(listMeaning('young', 1)).toBe(listMeaning('young', 5));
  });
});

describe('R-H O1a: Add card’s "Review N cards" (D192, LS-H1 Q2)', () => {
  /** The minute tick on Add card, and the snapshot it reads. */
  const TICK = T0;

  it('three saves 10, 20 and 30 s after the tick: 3, as the deck page counts them; the tick alone would say 0', async () => {
    const d = await db();
    const deck = await putDeck(d);
    for (const s of [10, 20, 30]) await write(d, deck.id, `Card ${s}`, at(s * SEC));
    const snap = await loadSnapshot(d, TICK);
    expect(deckDue(snap, deck.id, TICK).due.length).toBe(0); // the stale-tick trap: saves are stamped at the tap
    expect(dueAfterSave(snap, deck.id, TICK, at(30 * SEC))).toBe(3);
    // The deck page, a minute later, says the same.
    expect(deckDue(await loadSnapshot(d, at(MIN)), deck.id, at(MIN)).due.length).toBe(3);
    // A tick later than the last save wins.
    expect(dueAfterSave(snap, deck.id, at(MIN), at(30 * SEC))).toBe(3);
  });

  it('Both directions ×3: 3 (the reverse cards rest today); a 3-blank Cloze card: 1 (its siblings rest)', async () => {
    const d = await db();
    const bio = await putDeck(d, 'Biology');
    for (const s of [10, 20, 30]) await write(d, bio.id, `Both ${s}`, at(s * SEC), { both: true });
    expect(await d.cards.where('deckId').equals(bio.id).count()).toBe(6);
    expect(dueAfterSave(await loadSnapshot(d, TICK), bio.id, TICK, at(30 * SEC))).toBe(3);
    const chem = await putDeck(d, 'Chemistry', 'yellow');
    await addCard(d, await scheduler(), { deckId: chem.id, front: 'The {{c1::mitochondria}} turns {{c2::glucose}} into {{c3::ATP}}.', back: '', cloze: true }, at(10 * SEC));
    expect(dueAfterSave(await loadSnapshot(d, TICK), chem.id, TICK, at(10 * SEC))).toBe(1);
  });

  it('10 new cards with a test in 5 days: 2 (today’s share); nothing due: 0, so no link', async () => {
    const d = await db();
    const deck = await putDeck(d);
    await saveTest(d, deck.id, addDaysToKey(localDayKey(T0), 5));
    for (let i = 1; i <= 10; i++) await write(d, deck.id, `Term ${i}`, at(i * SEC));
    expect(dueAfterSave(await loadSnapshot(d, TICK), deck.id, TICK, at(10 * SEC))).toBe(2);
    const empty = await putDeck(d, 'Empty', 'pink');
    expect(dueAfterSave(await loadSnapshot(d, TICK), empty.id, TICK, at(10 * SEC))).toBe(0);
  });
});

describe('R-H O1b: Today’s Continue number (D192, LS-H1 Q3)', () => {
  /** Biology's session, begun 10 minutes ago. */
  const rec = (over: Partial<SessionRecord> = {}): SessionRecord => ({
    v: 1,
    scope: 'bio',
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

  /** Biology: A rated Good 5 minutes ago, B Again 30 s ago (back in 30 s), and `newOnes` new cards; Chemistry: `chem` new. */
  async function setup(newOnes: number, chem = 0) {
    const d = await db();
    await d.decks.add({ id: 'bio', name: 'Biology', colour: 'green', createdAt: at(-2 * DAY) });
    await d.decks.add({ id: 'chem', name: 'Chemistry', colour: 'yellow', createdAt: at(-2 * DAY) });
    const a = (await write(d, 'bio', 'A', at(-DAY))).card;
    const b = (await write(d, 'bio', 'B', at(-DAY + SEC))).card;
    const fresh: Card[] = [];
    for (let i = 0; i < newOnes; i++) fresh.push((await write(d, 'bio', `N${i}`, at(-DAY + (2 + i) * SEC))).card);
    for (let i = 0; i < chem; i++) await write(d, 'chem', `C${i}`, at(-DAY + i * SEC));
    await rateStored(d, a.id, Rating.Good, at(-5 * MIN));
    await rateStored(d, b.id, Rating.Again, at(-30 * SEC));
    return { d, a, b, fresh };
  }

  /** What Review's header says on arrival ("2 left"): its own count, for the same session. */
  async function reviewHeader(d: NigiriDb, r: SessionRecord): Promise<number> {
    const snap = await loadSnapshot(d, T0);
    const scoped = activeCards(snap.cards.filter((c) => r.scope === ALL_DECKS || c.deckId === r.scope));
    const due = computeDue({ cards: scoped, tests: snap.tests, firstReviewAt: snap.firstReviewAt, notesToday: notesTodayOf(snap, T0), now: T0 }).due;
    const rated = new Set(snap.recentReviews.filter((x) => x.reviewTime.getTime() >= r.startedAt && x.deckId === r.scope).map((x) => x.cardId));
    return leftCount(due, scoped, rated, T0, new Set(r.skipped));
  }

  it('1: one due + one back within 90 s: "2 cards left", the line says there is a short wait, equal to Review’s header', async () => {
    const { d } = await setup(1);
    const info = continueOf(rec(), await loadSnapshot(d, T0), T0)!;
    expect(info).toMatchObject({ reviewed: 2, left: 2, waiting: 1, deckName: 'Biology' });
    expect(studyCount(1, info)).toEqual({ n: 2, words: 'cards left' });
    expect(continueLine(info.reviewed, info.left, info.waiting)).toBe('2 reviewed so far. Under a minute, with a short wait.');
    expect(await reviewHeader(d, rec())).toBe(2);
  });

  it('2: none due + one waiting: "1 card left" (the waiting card is never counted as due on Today)', async () => {
    const { d } = await setup(0);
    const snap = await loadSnapshot(d, T0);
    const info = continueOf(rec(), snap, T0)!;
    expect(info).toMatchObject({ left: 1, waiting: 1 });
    expect(computeDue({ cards: activeCards(snap.cards), tests: snap.tests, firstReviewAt: snap.firstReviewAt, notesToday: notesTodayOf(snap, T0), now: T0 }).due).toHaveLength(0);
    expect(studyCount(0, info)).toEqual({ n: 1, words: 'card left' });
    expect(await reviewHeader(d, rec())).toBe(1);
  });

  it('2, Nigi (D196(2), LS-H2 F1): Nigi counts the cards left too, so it never says the day is done above "1 card left"', async () => {
    const { d } = await setup(0);
    const snap = await loadSnapshot(d, T0);
    const info = continueOf(rec(), snap, T0)!;
    const base = { firstMeeting: false, welcome: false, decks: snap.decks.length, cards: snap.cards.length, todayXp: 0, hour: 10 };
    // What Today passes while Continue is offered: the session's cards left, Study's number.
    for (const firstOfDay of [false, true]) {
      for (const goal of [null, 50]) {
        const nigi = nigiToday({ ...base, firstOfDay, goal, dueCount: info.left });
        expect(nigi.line ?? '').not.toMatch(/All done for today|Nothing due/);
        expect(nigi.pose).not.toBe('sleepy');
      }
    }
    // The trap: the due-now count (0 here) made Nigi say the day was done above "1 card left".
    expect(nigiToday({ ...base, firstOfDay: false, goal: null, dueCount: 0 }).line).toBe('All done for today. See you tomorrow.');
  });

  it('3: a skipped card is left out of the number, as Review leaves it out', async () => {
    const { d, fresh } = await setup(2);
    const r = rec({ skipped: [fresh[0].id] });
    const info = continueOf(r, await loadSnapshot(d, T0), T0)!;
    expect(info.left).toBe(2); // N1 due + B waiting
    expect(studyCount(2, info)).toEqual({ n: 2, words: 'cards left' });
    expect(await reviewHeader(d, r)).toBe(2);
  });

  it('4: another deck with cards due: the number is this session’s, not every deck’s due count', async () => {
    const { d } = await setup(3, 4);
    const snap = await loadSnapshot(d, T0);
    const allDue = computeDue({ cards: activeCards(snap.cards), tests: snap.tests, firstReviewAt: snap.firstReviewAt, notesToday: notesTodayOf(snap, T0), now: T0 }).due.length;
    expect(allDue).toBe(7);
    const info = continueOf(rec(), snap, T0)!;
    expect(info.left).toBe(4);
    expect(studyCount(allDue, info)).toEqual({ n: 4, words: 'cards left' });
    expect(continueLine(info.reviewed, info.left, info.waiting)).toBe(`2 reviewed so far. About 2${NBSP}minutes, with a short wait.`);
  });

  it('5: after a reload (a fresh read, the same record) the number is the same; once B is due it is no longer a wait', async () => {
    const { d } = await setup(1);
    const first = continueOf(rec(), await loadSnapshot(d, T0), T0)!;
    const again = continueOf(rec(), await loadSnapshot(d, T0), T0)!;
    expect(again).toEqual(first);
    const later = at(45 * SEC);
    const info = continueOf(rec(), await loadSnapshot(d, later), later)!;
    expect(info).toMatchObject({ left: 2, waiting: 0 });
    expect(continueLine(info.reviewed, info.left, info.waiting)).toBe('2 reviewed so far. Under a minute.');
  });

  it('6: without Continue nothing changes: the number is due now, "cards due"', async () => {
    const { d } = await setup(2);
    expect(continueOf(null, await loadSnapshot(d, T0), T0)).toBeNull();
    expect(studyCount(3, null)).toEqual({ n: 3, words: 'cards due' });
    expect(studyCount(1, null)).toEqual({ n: 1, words: 'card due' });
    expect(studyCount(0, null)).toBeNull();
    // About 4 minutes for 12 left, no wait.
    expect(continueLine(8, 12, 0)).toBe(`8 reviewed so far. About 4${NBSP}minutes.`);
    // D196(11): the line's two sentences, the second kept whole on Today.
    expect(continueParts(1, 1, 1)).toEqual(['1 reviewed so far.', 'Under a minute, with a short wait.']);
    expect(continueParts(8, 12, 0)).toEqual(['8 reviewed so far.', `About 4${NBSP}minutes.`]);
    expect(continueParts(1, 1, 1).join(' ')).toBe(continueLine(1, 1, 1));
  });
});

describe('R-H O3: Progress (D194, LS-H1 Q4)', () => {
  const day = (n: number) => addDaysToKey(localDayKey(T0), -n);
  const days = (...ago: number[]) => new Map(ago.map((n) => [day(n), 3]));

  it('the calendar sentence counts from the first day studied, up to the days shown; under 7 days, "so far"', () => {
    expect(calendarLine(new Map(), T0, 113)).toBeNull();
    expect(calendarLine(days(0), T0, 113)).toBe(`Studied on 1${NBSP}day so far.`);
    expect(calendarLine(days(0, 1, 3), T0, 113)).toBe(`Studied on 3${NBSP}days so far.`);
    expect(calendarLine(days(1, 6), T0, 113)).toBe(`Studied on 2${NBSP}days so far.`);
    expect(calendarLine(days(1, 7), T0, 113)).toBe(`Studied on 2 of the last 8${NBSP}days.`);
    // 40 days studied since the first, 55 days ago: the same sentence on a phone (113 days shown) and a laptop (225).
    const forty = days(...Array.from({ length: 40 }, (_, i) => (i === 0 ? 55 : i)));
    expect(calendarLine(forty, T0, 113)).toBe(`Studied on 40 of the last 56${NBSP}days.`);
    expect(calendarLine(forty, T0, 225)).toBe(calendarLine(forty, T0, 113));
    // A first day older than the grid: counted up to the days shown.
    expect(calendarLine(days(200, 3, 2), T0, 113)).toBe(`Studied on 2 of the last 113${NBSP}days.`);
    // Nothing studied inside the days shown: the empty line, never "0 of".
    expect(calendarLine(days(200), T0, 113)).toBeNull();
    // A day after today (a clock set back) isn't counted.
    expect(calendarLine(new Map([[addDaysToKey(localDayKey(T0), 1), 2]]), T0, 113)).toBeNull();
    // The day the sentence counts from (D197: the days before it are ordinary empty days in the grid).
    expect(firstStudiedDay(days(0, 1, 3), T0)).toBe(day(3));
    expect(firstStudiedDay(forty, T0)).toBe(day(55));
    expect(firstStudiedDay(new Map(), T0)).toBeNull();
    expect(firstStudiedDay(new Map([[day(4), 0]]), T0)).toBeNull();
    expect(firstStudiedDay(new Map([[addDaysToKey(localDayKey(T0), 1), 2]]), T0)).toBeNull();
  });

  it('"Where your cards are now": each deck with cards, its counts equal to the Decks tab’s and Stats’; empty decks left out; all set aside in words only', async () => {
    const d = await db();
    const bio = await putDeck(d, 'Biology', 'green', at(-3 * DAY));
    await putDeck(d, 'Empty', 'pink', at(-2 * DAY));
    const hist = await putDeck(d, 'History', 'purple', at(-DAY));
    await mature(d, bio.id, 'M');
    const y = (await write(d, bio.id, 'Y', at(-3 * DAY))).card;
    await rateStored(d, y.id, Rating.Good, at(-DAY));
    const l = (await write(d, bio.id, 'L', at(-DAY))).card;
    await rateStored(d, l.id, Rating.Again, at(-30 * SEC));
    await write(d, bio.id, 'N', at(-DAY));
    const aside = (await write(d, bio.id, 'S', at(-DAY))).card;
    await setAside(d, aside.id, at(-MIN));
    const h = [];
    for (let i = 0; i < 3; i++) h.push((await write(d, hist.id, `H${i}`, at(-DAY))).card.id);
    await setAside(d, h, at(-MIN));

    const snap = await loadSnapshot(d, T0);
    const rows = stageRowsOf(snap, T0);
    // Newest deck first (orderDecks), Empty left out.
    expect(rows.map((r) => r.deck.name)).toEqual(['History', 'Biology']);
    const decksTab = deckRowsOf(snap, T0);
    for (const row of rows) {
      const tab = decksTab.find((r) => r.deck.id === row.deck.id)!;
      expect([row.count, row.aside, row.stages]).toEqual([tab.count, tab.aside, tab.stages]);
      const history = await readDeckHistory(d, row.deck.id);
      const stats = deckStats(history.cards, history.reviews, T0, history.notes);
      expect([row.count, row.aside, row.stages]).toEqual([stats.total, stats.setAside, stats.stages]);
    }
    const words = rows.map((r) => `${r.count}${NBSP}cards: ${stageParts(r.stages, r.aside)}`);
    expect(words).toEqual([`3${NBSP}cards: 3${NBSP}set${NBSP}aside`, `5${NBSP}cards: 1${NBSP}mature, 1${NBSP}young, 1${NBSP}learning, 1${NBSP}new, 1${NBSP}set${NBSP}aside`]);
    // Facts only: no word that claims knowledge, no percentage, nothing that adds decks together.
    for (const w of words) expect(w).not.toMatch(/mastered|know|learned|recall|memory|strength|score|ready|grade|%/i);
    // No deck with cards: no tile.
    const d2 = await db();
    await putDeck(d2, 'Empty');
    expect(stageRowsOf(await loadSnapshot(d2, T0), T0)).toEqual([]);
  });
});
