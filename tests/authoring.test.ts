// R-B faster authoring (D137, D138; mockups/r-b-plan.md §6): Paste a list's parser, the format bar's edits,
// the notes under Front, the one saveCards contract (order, retry, nothing on a failure), XP for pasted cards,
// the backup's origin, Test mode with a big paste, Add card's draft id, and R-A's carried Done line.
// Vitest, fake-indexeddb and the real pinned ts-fsrs; T0 = 2026-11-09T15:00Z (10:00 in New York).
import { afterEach, describe, expect, it } from 'vitest';
import { Rating } from 'ts-fsrs';
import { checkBackup, exportBackupText, readAll, restoreBackup } from '../src/lib/backup';
import { NBSP } from '../src/lib/copy';
import type { NigiriDb } from '../src/lib/db';
import { undoneNote } from '../src/lib/doneSummary';
import { DRAFT_KEY, readDraft } from '../src/lib/draft';
import { boldActive, listActive, listEnter, toggleBold, toggleList, type TextState } from '../src/lib/formatting';
import { keyboardOffset } from '../src/lib/keyboardOffset';
import { xpToday } from '../src/lib/onboarding';
import { PASTE_KEY, parsePasteDraft } from '../src/lib/pasteDraft';
import { chooseSplit, needsFix, parseList, showsSplits, summaryLine, tallyRows, twiceInList, uncheckedLine } from '../src/lib/pasteList';
import { findDuplicate, indexFronts, isMultiPart, questionCount, questionKey } from '../src/lib/quality';
import { computeDue } from '../src/lib/queue';
import { EmptySideError, MissingDeckError, addCard, isRetry, saveCards, saveRating, snapshotOf, type CardDraft } from '../src/lib/saves';
import { State, newCardFields } from '../src/lib/scheduler';
import { fitCheck } from '../src/lib/testMode';
import { addDaysToKey, localDayKey } from '../src/lib/time';
import { xpOf } from '../src/lib/xp';
import { at, DAY, freshDb, NO_NOTES, promptsIn, putDeck, scheduler, SEC, T0 } from './helpers';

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

/** Sequential ids, so a fixture's rows are easy to name. */
function ids(prefix = 'r') {
  let n = 0;
  return () => `${prefix}${++n}`;
}

/** "|" marks the caret, "[" and "]" a selection: the state as a test can read it. */
function st(marked: string): TextState {
  const caret = marked.indexOf('|');
  if (caret !== -1) return { value: marked.replace('|', ''), start: caret, end: caret };
  const s = marked.indexOf('[');
  const e = marked.indexOf(']') - 1;
  return { value: marked.replace('[', '').replace(']', ''), start: s, end: e };
}
function show(t: TextState): string {
  if (t.start === t.end) return `${t.value.slice(0, t.start)}|${t.value.slice(t.start)}`;
  return `${t.value.slice(0, t.start)}[${t.value.slice(t.start, t.end)}]${t.value.slice(t.end)}`;
}

function drafts(deckId: string, n: number, prefix = 'd'): CardDraft[] {
  return Array.from({ length: n }, (_, i) => ({ id: `${prefix}${i + 1}`, deckId, front: `Term ${i + 1}`, back: `Meaning ${i + 1}` }));
}

describe('1. pasteList: one fixture per rule', () => {
  it('a tab splits, and wins over dashes', () => {
    const [r] = parseList('osmosis\twater - through a membrane', { makeId: ids() }).rows;
    expect(r).toMatchObject({ id: 'r1', front: 'osmosis', back: 'water - through a membrane', problem: null, ticked: false });
  });
  it('one spaced dash of each kind splits', () => {
    const { rows } = parseList('a - one\nb – two\nc — three', { makeId: ids() });
    expect(rows.map((r) => [r.front, r.back, r.problem])).toEqual([
      ['a', 'one', null],
      ['b', 'two', null],
      ['c', 'three', null],
    ]);
  });
  it('an unspaced hyphen never splits: "well-known - famous" splits at the spaced dash only', () => {
    const [r] = parseList('well-known - famous').rows;
    expect([r.front, r.back, r.problem]).toEqual(['well-known', 'famous', null]);
  });
  it('no dash: "No dash", the whole line in Front', () => {
    const [r] = parseList('photosynthesis: light into sugar').rows;
    expect([r.front, r.back, r.problem, r.splits]).toEqual(['photosynthesis: light into sugar', '', 'no-dash', null]);
    expect(needsFix(r)).toBe(true);
  });
  it('two dashes: "Several dashes", not split, with the first and last splits on offer', () => {
    const [r] = parseList('Golgi - packages proteins - ships them').rows;
    expect([r.front, r.back, r.problem]).toEqual(['Golgi - packages proteins - ships them', '', 'several-dashes']);
    expect(r.splits).toEqual({ first: { front: 'Golgi', back: 'packages proteins - ships them' }, last: { front: 'Golgi - packages proteins', back: 'ships them' } });
    expect(showsSplits(r)).toBe(true);
    const first = chooseSplit(r, 'first');
    expect([first.front, first.back, first.split, needsFix(first), first.ticked]).toEqual(['Golgi', 'packages proteins - ships them', 'first', false, false]);
    expect(chooseSplit(r, 'last')).toMatchObject({ front: 'Golgi - packages proteins', back: 'ships them', split: 'last' });
  });
  it('several tabs: "Several tabs" with Split at first and last tab (D138)', () => {
    const [r] = parseList('a\tb\tc').rows;
    expect(r.problem).toBe('several-tabs');
    expect(r.splits).toEqual({ first: { front: 'a', back: 'b\tc' }, last: { front: 'a\tb', back: 'c' } });
  });
  it('one leading bullet is dropped (- – — • *)', () => {
    const { rows } = parseList('- a - 1\n– b - 2\n— c - 3\n• d - 4\n* e - 5');
    expect(rows.map((r) => [r.front, r.back])).toEqual([
      ['a', '1'],
      ['b', '2'],
      ['c', '3'],
      ['d', '4'],
      ['e', '5'],
    ]);
  });
  it('an empty side after a split: "Empty front", "Empty back"', () => {
    const { rows } = parseList('\tmeaning only\nterm only\t');
    expect(rows.map((r) => r.problem)).toEqual(['empty-front', 'empty-back']);
    expect(rows.every(needsFix)).toBe(true);
  });
  it('a dash at the very end with a space before it splits: "mitosis -" and "mitosis - " are "Empty back" (D139(4))', () => {
    const { rows } = parseList('mitosis -\nmitosis - \nosmosis –\nwell-known-');
    expect(rows.map((r) => [r.front, r.back, r.problem])).toEqual([
      ['mitosis', '', 'empty-back'],
      ['mitosis', '', 'empty-back'],
      ['osmosis', '', 'empty-back'],
      // No space before the dash: not a separator.
      ['well-known-', '', 'no-dash'],
    ]);
    expect(rows.every(needsFix)).toBe(true);
    // An end dash counts as one of several: "a - b -" is ambiguous.
    const [r] = parseList('a - b -').rows;
    expect([r.problem, r.splits]).toEqual(['several-dashes', { first: { front: 'a', back: 'b -' }, last: { front: 'a - b', back: '' } }]);
  });
  it('blank lines are skipped and CRLF reads like LF', () => {
    const { rows } = parseList('a - 1\r\n\r\n   \r\nb - 2\r\n');
    expect(rows.map((r) => [r.front, r.back])).toEqual([
      ['a', '1'],
      ['b', '2'],
    ]);
  });
  it('140 lines: 100 rows, 40 lines back unchecked', () => {
    const text = Array.from({ length: 140 }, (_, i) => `t${i + 1} - m${i + 1}`).join('\n');
    const res = parseList(text);
    expect(res.rows).toHaveLength(100);
    expect(res.restCount).toBe(40);
    expect(res.rest.split('\n')[0]).toBe('t101 - m101');
    expect(new Set(res.rows.map((r) => r.id)).size).toBe(100);
    expect(uncheckedLine(40)).toBe(`40${NBSP}lines weren't checked. Up to 100 at a time.`);
  });
  it('the summary counts each row once, and duplicates repeat on later copies only', () => {
    const { rows } = parseList('mitosis - a\nMitosis - b\nphoto\nosmosis - c', { makeId: ids() });
    const twice = twiceInList(rows);
    expect([...twice]).toEqual(['r2']);
    const tally = tallyRows(rows, (r) => twice.has(r.id) || r.front === 'osmosis');
    expect(tally).toEqual({ lines: 4, ready: 1, fix: 1, duplicates: 2 });
    expect(summaryLine(tally)).toBe(`4${NBSP}lines: 1 ready, 1 needs a fix, 2${NBSP}duplicates.`);
    expect(summaryLine({ lines: 40, ready: 34, fix: 4, duplicates: 2 })).toBe(`40${NBSP}lines: 34 ready, 4 need a fix, 2${NBSP}duplicates.`);
    expect(summaryLine({ lines: 1, ready: 1, fix: 0, duplicates: 0 })).toBe(`1${NBSP}line: 1 ready.`);
  });
  it("the paste draft reads back, and anything off reads as none", () => {
    const { rows } = parseList('a - 1\nb - b - c', { makeId: ids() });
    const ok = { v: 1, deckId: 'bio', step: 'rows', rows: [{ ...rows[0], ticked: true }, chooseSplit(rows[1], 'last')], more: 'c - 3', rest: 1 };
    expect(parsePasteDraft(JSON.stringify(ok))).toEqual(ok);
    // Only real overflow keeps its note: a draft from before `rest`, or text typed into Paste more, has none.
    const { rest: _rest, ...typed } = ok;
    void _rest;
    expect(parsePasteDraft(JSON.stringify(typed))).toEqual(typed);
    expect(parsePasteDraft(JSON.stringify({ ...ok, more: null }))).toEqual({ ...typed, more: null });
    expect(parsePasteDraft(JSON.stringify({ ...ok, rest: -1 }))).toBeNull();
    expect(parsePasteDraft(JSON.stringify({ v: 1, deckId: null, step: 'text', text: 'x - y' }))).toEqual({ v: 1, deckId: null, step: 'text', text: 'x - y' });
    expect(parsePasteDraft('{nope')).toBeNull();
    expect(parsePasteDraft(JSON.stringify({ ...ok, rows: [{ ...rows[0], problem: 'odd' }] }))).toBeNull();
    expect(parsePasteDraft(JSON.stringify({ ...ok, rows: [rows[0], rows[0]] }))).toBeNull();
    expect(PASTE_KEY).toBe('nigiri:paste');
  });
});

describe('2. formatting', () => {
  it('Bold wraps a selection and keeps it selected; again unwraps it', () => {
    const on = toggleBold(st('[mitosis]'));
    expect(show(on)).toBe('**[mitosis]**');
    expect(on.message).toBe('Bold added.');
    expect(boldActive(on)).toBe(true);
    const off = toggleBold(on);
    expect(show(off)).toBe('[mitosis]');
    expect(off.message).toBe('Bold removed.');
    expect(boldActive(off)).toBe(false);
  });
  it('Bold skips a leading "- " and outer spaces, line by line', () => {
    expect(show(toggleBold(st('[- prophase \n- metaphase]')))).toBe('- **[prophase** \n- **metaphase]**');
    expect(toggleBold(st('[**mitosis**]')).value).toBe('mitosis');
  });
  it('Bold on part of a bold run takes just that part out of it', () => {
    expect(show(toggleBold(st('**mi[tos]is**')))).toBe('**mi**[tos]**is**');
  });
  it('with a caret: an empty pair, then removing it; and past a closing ** (D138)', () => {
    const pair = toggleBold(st('a |b'));
    expect(show(pair)).toBe('a **|**b');
    expect(boldActive(pair)).toBe(true);
    expect(show(toggleBold(pair))).toBe('a |b');
    const past = toggleBold(st('**mitosis|** makes'));
    expect(show(past)).toBe('**mitosis**| makes');
    expect(past.value).toBe('**mitosis** makes');
    // UI-CRIT-19C 3: the move is announced in the polite line.
    expect(past.message).toBe('Bold ended.');
    expect(boldActive(st('**mito|sis**'))).toBe(true);
    expect(boldActive(st('**mitosis**| x'))).toBe(false);
  });
  it('List toggles "- " on every line the selection touches', () => {
    const on = toggleList(st('[a\nb]\nc'));
    expect(show(on)).toBe('- [a\n- b]\nc');
    expect(on.message).toBe('List started.');
    expect(listActive(on)).toBe(true);
    const off = toggleList(on);
    expect(show(off)).toBe('[a\nb]\nc');
    expect(off.message).toBe('List ended.');
    expect(show(toggleList(st('|')))).toBe('- |');
    // A selection that ends at the start of a line leaves that line alone.
    expect(toggleList(st('[a\n]b')).value).toBe('- a\nb');
  });
  it('Enter on a list line goes on with the list; on an empty "- " it ends it', () => {
    const next = listEnter(st('- prophase|'))!;
    expect(show(next)).toBe('- prophase\n- |');
    const typed = { ...next, value: `${next.value}metaphase`, start: next.start + 9, end: next.end + 9 };
    const again = listEnter(typed)!;
    expect(show(again)).toBe('- prophase\n- metaphase\n- |');
    const end = listEnter(again)!;
    expect(show(end)).toBe('- prophase\n- metaphase\n|');
    expect(end.message).toBe('List ended.');
    expect(listEnter(st('plain|'))).toBeNull();
    expect(listEnter(st('|- before the dash'))).toBeNull();
  });
  it('the keyboard offset is the space under the visual viewport, never below 0', () => {
    expect(keyboardOffset(844, { height: 500, offsetTop: 0 })).toBe(344);
    expect(keyboardOffset(844, { height: 844, offsetTop: 0 })).toBe(0);
    expect(keyboardOffset(844, { height: 900, offsetTop: 0 })).toBe(0);
  });
});

describe('3. quality', () => {
  it('questionKey: marks, case and spacing don’t count; punctuation does', () => {
    expect(questionKey('**Osmosis**')).toBe('osmosis');
    expect(questionKey(' OSMOSIS ')).toBe('osmosis');
    expect(questionKey('osmosis?')).not.toBe(questionKey('osmosis'));
    expect(questionKey('What  is\nosmosis')).toBe('what is osmosis');
    expect(questionKey('Café')).toBe(questionKey('Café'));
  });
  it('multi-part: two questions with words between', () => {
    expect(isMultiPart('What is X? Why?')).toBe(true);
    expect(questionCount('What is X? Why?')).toBe(2);
    expect(isMultiPart('What?')).toBe(false);
    expect(isMultiPart('?? ')).toBe(false);
  });
  it('the duplicate names the current deck when it has one, else the newest match; the edited card is left out', () => {
    const cards = [
      { id: 'a', deckId: 'chem', front: 'Osmosis', createdAt: at(5 * SEC) },
      { id: 'b', deckId: 'bio', front: '**Osmosis**', createdAt: at(1 * SEC) },
      { id: 'c', deckId: 'hist', front: 'osmosis', createdAt: at(9 * SEC) },
    ];
    const index = indexFronts(cards);
    expect(findDuplicate('osmosis', index, { deckId: 'bio' })?.id).toBe('b');
    expect(findDuplicate('osmosis', index, { deckId: null })?.id).toBe('c');
    expect(findDuplicate('osmosis', index, { deckId: 'bio', ignoreId: 'b' })?.id).toBe('c');
    expect(findDuplicate('osmosis?', index)).toBeNull();
    expect(findDuplicate('', index)).toBeNull();
  });
  it("the draft's own card is left out only when it is exactly the draft: a restored id with an edited back still finds it (LS-19D 2)", () => {
    const stored = [{ id: 'x', deckId: 'bio', kind: 'basic' as const, front: 'Osmosis', back: 'Water', createdAt: at(SEC) }];
    const index = indexFronts(stored);
    const byId = new Map(stored.map((c) => [c.id, c]));
    // As Add card and Paste a list do it: ignore the id only for a true retry.
    const note = (draft: CardDraft) => findDuplicate(draft.front, index, { deckId: draft.deckId, ignoreId: isRetry(byId.get(draft.id), draft) ? draft.id : undefined });
    expect(note({ id: 'x', deckId: 'bio', front: 'Osmosis', back: 'Water, edited' })?.id).toBe('x');
    expect(note({ id: 'x', deckId: 'chem', front: 'Osmosis', back: 'Water' })?.id).toBe('x');
    expect(note({ id: 'x', deckId: 'bio', front: ' Osmosis ', back: 'Water ' })).toBeNull();
  });
});

describe('4–6. saveCards', () => {
  it('k = 3: createdAt T−2, T−1, T; dueAt T; New, reps 0, cardId = id; due after one overdue studied card, in list order', async () => {
    const d = await db();
    const s = await scheduler();
    const deck = await putDeck(d);
    // One studied card, overdue at T0: Good 10 days ago waits about 4.8 days.
    const old = (await addCard(d, s, { deckId: deck.id, front: 'Old', back: 'One' }, at(-10 * DAY))).card;
    await saveRating(d, s, snapshotOf(old), Rating.Good, at(-10 * DAY));
    const res = await saveCards(d, s, drafts(deck.id, 3), T0, { origin: 'paste' });
    expect(res.results.map((r) => r.status)).toEqual(['added', 'added', 'added']);
    expect(res.decks.get(deck.id)?.count).toBe(4);
    const stored = await Promise.all(['d1', 'd2', 'd3'].map((id) => d.cards.get(id)));
    expect(stored.map((c) => c!.createdAt.getTime() - T0.getTime())).toEqual([-2, -1, 0]);
    for (const c of stored) {
      expect(c!.dueAt.getTime()).toBe(T0.getTime());
      expect(c!.state).toBe(State.New);
      expect(c!.reps).toBe(0);
      expect(c!.cardId).toBe(c!.id);
      expect((await d.notes.get(c!.noteId))!.origin).toBe('paste');
      expect([c!.suspendedAt, c!.flaggedAt, c!.suspendedSpans]).toEqual([null, null, []]);
    }
    const all = await d.cards.toArray();
    const { due } = computeDue({ cards: all, tests: new Map(), firstReviewAt: new Map(), notesToday: NO_NOTES, now: T0 });
    expect(due.map(promptsIn(await d.notes.toArray()))).toEqual(['Old', 'Term 1', 'Term 2', 'Term 3']);
  });

  it('one card from Add card keeps createdAt = now and carries no origin', async () => {
    const d = await db();
    const s = await scheduler();
    const deck = await putDeck(d);
    const { card, note, status } = await addCard(d, s, { id: 'x1', deckId: deck.id, front: 'A', back: 'B' }, T0);
    expect([card.id, status, card.createdAt.getTime(), 'origin' in note]).toEqual(['x1', 'added', T0.getTime(), false]);
  });

  /** Counts every write to the cards store (add, update, delete) from here on. */
  function countWrites(d: NigiriDb) {
    const n = { writes: 0 };
    const bump = () => void (n.writes += 1);
    d.cards.hook('creating', bump);
    d.cards.hook('updating', bump);
    d.cards.hook('deleting', bump);
    return n;
  }

  /** Three pasted cards at T0; d1 rated Good at T0 + 30 s. */
  async function ratedBatch() {
    const d = await db();
    const s = await scheduler();
    const deck = await putDeck(d);
    const batch = drafts(deck.id, 3);
    await saveCards(d, s, batch, T0, { origin: 'paste' });
    await saveRating(d, s, snapshotOf((await d.cards.get('d1'))!), Rating.Good, at(30 * SEC));
    return { d, s, deck, batch, before: JSON.stringify(await d.cards.get('d1')), cards: await d.cards.count(), reviews: await d.reviews.count() };
  }

  it('5. an identical retry after row 1 was rated Good writes nothing: counts, schedule and createdAt stay (D139)', async () => {
    const { d, s, batch, before, cards, reviews } = await ratedBatch();
    const writes = countWrites(d);
    const again = await saveCards(d, s, batch, at(60 * SEC), { origin: 'paste' });
    expect(again.results.map((r) => r.status)).toEqual(['already', 'already', 'already']);
    expect(again.results.map((r) => r.card.id)).toEqual(['d1', 'd2', 'd3']);
    expect([await d.cards.count(), await d.reviews.count()]).toEqual([cards, reviews]);
    expect(JSON.stringify(await d.cards.get('d1'))).toBe(before);
    expect(writes.writes).toBe(0);
  });

  it('a retry with outer spaces is still the same card: already, nothing written', async () => {
    const { d, s, batch, before } = await ratedBatch();
    const writes = countWrites(d);
    const res = await saveCards(d, s, [{ ...batch[0], front: '  Term 1 ', back: '\nMeaning 1  ' }], at(60 * SEC));
    expect(res.results[0].status).toBe('already');
    expect(JSON.stringify(await d.cards.get('d1'))).toBe(before);
    expect(writes.writes).toBe(0);
  });

  it('the same id and deck with the back edited is a new card with a new id; d1 and its review stay (D139)', async () => {
    const { d, s, batch, before, cards, reviews } = await ratedBatch();
    const T = at(60 * SEC);
    const res = await saveCards(d, s, [{ ...batch[0], back: 'Meaning 1, edited' }], T);
    const [one] = res.results;
    expect([one.status, one.draftId]).toEqual(['added', 'd1']);
    expect(one.card.id).not.toBe('d1');
    const made = (await d.cards.get(one.card.id))!;
    const text = (await d.notes.get(made.noteId))!;
    expect([made.cardId, made.state, made.reps, text.front, text.back]).toEqual([made.id, State.New, 0, 'Term 1', 'Meaning 1, edited']);
    expect([made.dueAt.getTime(), made.createdAt.getTime()]).toEqual([T.getTime(), T.getTime()]);
    expect(JSON.stringify(await d.cards.get('d1'))).toBe(before);
    expect([await d.cards.count(), await d.reviews.count()]).toEqual([cards + 1, reviews]);
  });

  it('the same id with the front edited is a new card too', async () => {
    const { d, s, batch, before } = await ratedBatch();
    const writes = countWrites(d);
    const res = await saveCards(d, s, [{ ...batch[0], front: 'Term 1, edited' }], at(60 * SEC));
    expect(res.results[0].status).toBe('added');
    expect(res.results[0].card.id).not.toBe('d1');
    expect(JSON.stringify(await d.cards.get('d1'))).toBe(before);
    // The counter sees writes: exactly one, the new card.
    expect(writes.writes).toBe(1);
  });

  it('a batch [d1 identical, d2 edited, d4 new] is already, added, added; the two added get createdAt T−1 and T', async () => {
    const { d, s, batch } = await ratedBatch();
    const T = at(60 * SEC);
    const res = await saveCards(d, s, [batch[0], { ...batch[1], back: 'Meaning 2, edited' }, { id: 'd4', deckId: batch[0].deckId, front: 'Term 4', back: 'Meaning 4' }], T);
    expect(res.results.map((r) => r.status)).toEqual(['already', 'added', 'added']);
    expect(res.results[1].card.id).not.toBe('d2');
    expect(res.results[2].card.id).toBe('d4');
    expect(res.results.slice(1).map((r) => r.card.createdAt.getTime() - T.getTime())).toEqual([-1, 0]);
    expect(await d.cards.count()).toBe(5);
    expect((await d.notes.get('d2'))!.back).toBe('Meaning 2');
  });

  it('two tabs with one draft id, A/B then A/B2: two cards; X keeps A/B and its review; writing XP 30', async () => {
    const d = await db();
    const s = await scheduler();
    const deck = await putDeck(d);
    const x = (await addCard(d, s, { id: 'X', deckId: deck.id, front: 'A', back: 'B' }, T0)).card;
    await saveRating(d, s, snapshotOf(x), Rating.Good, at(SEC));
    const second = await addCard(d, s, { id: 'X', deckId: deck.id, front: 'A', back: 'B2' }, at(2 * SEC));
    expect(second.status).toBe('added');
    expect(second.card.id).not.toBe('X');
    expect(second.count).toBe(2);
    const stored = (await d.cards.get('X'))!;
    const text = (await d.notes.get('X'))!;
    expect([text.front, text.back, stored.reps]).toEqual(['A', 'B', 1]);
    const reviews = await d.reviews.toArray();
    expect(reviews.map((r) => r.cardId)).toEqual(['X']);
    expect(xpOf(await d.cards.toArray(), [], await d.notes.toArray()).writing).toBe(30);
  });

  it('a pasted row saved again with other text becomes a new card that keeps origin paste (writing XP unchanged)', async () => {
    const d = await db();
    const s = await scheduler();
    const deck = await putDeck(d);
    await saveCards(d, s, [{ id: 'p1', deckId: deck.id, front: 'A', back: 'B' }], T0, { origin: 'paste' });
    const res = await saveCards(d, s, [{ id: 'p1', deckId: deck.id, front: 'A', back: 'B2' }], at(SEC), { origin: 'paste' });
    expect(res.results[0].status).toBe('added');
    expect(res.results[0].note.origin).toBe('paste');
    expect((await d.notes.get(res.results[0].note.id))!.origin).toBe('paste');
    expect(xpOf(await d.cards.toArray(), [], await d.notes.toArray()).writing).toBe(0);
  });

  it('an id already used in another deck becomes a new card with its own id', async () => {
    const d = await db();
    const s = await scheduler();
    const bio = await putDeck(d, 'Biology');
    const chem = await putDeck(d, 'Chemistry', 'yellow');
    await saveCards(d, s, [{ id: 'same', deckId: bio.id, front: 'A', back: 'B' }], T0);
    const res = await saveCards(d, s, [{ id: 'same', deckId: chem.id, front: 'A', back: 'B' }], at(SEC));
    expect(res.results[0].status).toBe('added');
    expect(res.results[0].card.id).not.toBe('same');
    expect(res.results[0].card.cardId).toBe(res.results[0].card.id);
    expect(await d.cards.count()).toBe(2);
  });

  it('6. an empty side in draft 2 of 3 throws with index 1 and saves nothing; so does a missing deck', async () => {
    const d = await db();
    const s = await scheduler();
    const deck = await putDeck(d);
    const batch = drafts(deck.id, 3);
    batch[1] = { ...batch[1], back: '  \n ' };
    const err = await saveCards(d, s, batch, T0).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(EmptySideError);
    expect((err as EmptySideError).index).toBe(1);
    expect((err as EmptySideError).side).toBe('back');
    expect(await d.cards.count()).toBe(0);
    await expect(saveCards(d, s, drafts('gone', 2), T0)).rejects.toBeInstanceOf(MissingDeckError);
    await expect(saveCards(d, s, [...drafts(deck.id, 1), ...drafts('gone', 1, 'g')], T0)).rejects.toBeInstanceOf(MissingDeckError);
    expect(await d.cards.count()).toBe(0);
    await expect(saveCards(d, s, drafts(deck.id, 101), T0)).rejects.toThrow(/At most 100/);
    expect(await d.cards.count()).toBe(0);
  });
});

describe('7. XP for pasted cards (D137)', () => {
  it('2 written and 100 pasted cards, no reviews: writing 30', async () => {
    const s = await scheduler();
    const make = (id: string) => ({ ...newCardFields(s, id, T0), id, noteId: id });
    const note = (id: string, origin?: 'paste') => ({ id, ...(origin ? { origin } : {}) });
    const ids = ['w1', 'w2', ...Array.from({ length: 100 }, (_, i) => `p${i}`)];
    const cards = ids.map(make);
    const notes = ids.map((id) => note(id, id.startsWith('p') ? 'paste' : undefined));
    expect(xpOf(cards, [], notes)).toEqual({ review: 0, writing: 30, bonus: 0, total: 30 });
  });
  it('a fresh device pastes 100 and reviews 10 with any ratings: xpToday 120 (100 + 20 bonus)', async () => {
    const d = await db();
    const s = await scheduler();
    const deck = await putDeck(d);
    await saveCards(d, s, drafts(deck.id, 100), T0, { origin: 'paste' });
    const grades = [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy];
    for (let i = 0; i < 10; i++) {
      const c = (await d.cards.get(`d${i + 1}`))!;
      await saveRating(d, s, snapshotOf(c), grades[i % 4], at((i + 1) * SEC));
    }
    const [cards, reviews, notes] = [await d.cards.toArray(), await d.reviews.toArray(), await d.notes.toArray()];
    expect(xpToday(cards, reviews, notes, at(20 * SEC))).toBe(120);
    expect(xpOf(cards, reviews, notes)).toEqual({ review: 100, writing: 0, bonus: 20, total: 120 });
  });
});

describe('8. the backup keeps origin', () => {
  it('Export → Restore with 3 pasted and 1 written: origin kept, writing 15', async () => {
    const d = await db();
    const s = await scheduler();
    const deck = await putDeck(d);
    await saveCards(d, s, drafts(deck.id, 3, 'p'), T0, { origin: 'paste' });
    await addCard(d, s, { id: 'w', deckId: deck.id, front: 'Written', back: 'By hand' }, at(SEC));
    const text = await exportBackupText(d, at(2 * SEC));
    const file = JSON.parse(text) as { notes: Record<string, unknown>[]; cards: Record<string, unknown>[] };
    // D140: origin is the note's; cards carry none.
    expect(file.notes.filter((c) => c.origin === 'paste')).toHaveLength(3);
    expect('origin' in file.notes.find((c) => c.id === 'w')!).toBe(false);
    expect(file.cards.some((c) => 'origin' in c)).toBe(false);
    const other = await db();
    const res = await restoreBackup(other, text);
    expect(res.ok).toBe(true);
    const back = await readAll(other);
    expect(back.notes.filter((c) => c.origin === 'paste').map((c) => c.id).sort()).toEqual(['p1', 'p2', 'p3']);
    expect(xpOf(back.cards, [], back.notes).writing).toBe(15);
  });
  it("a file with origin 'typed' is refused and nothing changes", async () => {
    const d = await db();
    const s = await scheduler();
    const deck = await putDeck(d);
    await saveCards(d, s, drafts(deck.id, 2), T0, { origin: 'paste' });
    const file = JSON.parse(await exportBackupText(d, at(SEC))) as { notes: Record<string, unknown>[] };
    file.notes[0].origin = 'typed';
    const text = JSON.stringify(file);
    expect(checkBackup(text)).toMatchObject({ ok: false, message: "A card has a setting Nigiri doesn't know.", detail: 'origin: typed' });
    const before = JSON.stringify(await readAll(d));
    const res = await restoreBackup(d, text);
    expect(res.ok).toBe(false);
    expect(JSON.stringify(await readAll(d))).toBe(before);
  });
});

describe('9. Test mode with a big paste (no new workload rule, D137)', () => {
  it('a test 10 days ahead and 100 pasted cards: share 10 = rows 1–10, 90 held back, 4 minutes a day; the day before, 100 due', async () => {
    const d = await db();
    const s = await scheduler();
    const deck = await putDeck(d);
    await saveCards(d, s, drafts(deck.id, 100), T0, { origin: 'paste' });
    const cards = await d.cards.toArray();
    const test = { deckId: deck.id, date: addDaysToKey(localDayKey(T0), 10) };
    const tests = new Map([[deck.id, test]]);
    const today = computeDue({ cards, tests, firstReviewAt: new Map(), notesToday: NO_NOTES, now: at(SEC) });
    expect(today.shares.get(deck.id)?.share).toBe(10);
    expect(today.due.map((c) => c.id)).toEqual(Array.from({ length: 10 }, (_, i) => `d${i + 1}`));
    expect(today.heldBack.size).toBe(90);
    // 100 cards × 20 s ÷ 10 days = 200 s, rounded up to 4 minutes.
    expect(fitCheck([{ deckId: deck.id, cardCount: 100, test }], 15, at(SEC)).decks[0].minutes).toBe(4);
    const dayBefore = computeDue({ cards, tests, firstReviewAt: new Map(), notesToday: NO_NOTES, now: at(9 * DAY) });
    expect(dayBefore.due).toHaveLength(100);
  });
});

describe('10. Add card’s draft id (D137)', () => {
  it('a draft whose id is already a stored card saves as already: no second card', async () => {
    const d = await db();
    const s = await scheduler();
    const deck = await putDeck(d);
    // The save committed, then the app died before the draft was cleared.
    await addCard(d, s, { id: 'draft-1', deckId: deck.id, front: 'Osmosis', back: 'Water' }, T0);
    const stored: Record<string, string> = {
      [DRAFT_KEY]: JSON.stringify({ id: 'draft-1', deckId: deck.id, front: 'Osmosis', back: 'Water' }),
    };
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => stored[k] ?? null,
      setItem: (k: string, v: string) => void (stored[k] = v),
      removeItem: (k: string) => void delete stored[k],
    };
    const draft = readDraft()!;
    expect(draft.id).toBe('draft-1');
    const again = await addCard(d, s, draft, at(SEC));
    expect(again.status).toBe('already');
    expect(again.count).toBe(1);
    expect(await d.cards.count()).toBe(1);
  });
  it('a draft from before R-B (no id) gets one when read', () => {
    const stored: Record<string, string> = { [DRAFT_KEY]: JSON.stringify({ deckId: 'x', front: 'half', back: '' }) };
    (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => stored[k] ?? null };
    const draft = readDraft()!;
    expect(draft.front).toBe('half');
    expect(draft.id).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('11. R-A carried: the Done line after an undo', () => {
  it('a restored card set aside in another window says so; a skipped one is still due', async () => {
    const s = await scheduler();
    const card = { ...newCardFields(s, 'c', T0), id: 'c', suspendedAt: null as Date | null };
    expect(undoneNote('Good', true, { ...card, suspendedAt: at(SEC) })).toBe('Your Good rating is undone. That card is set aside.');
    expect(undoneNote('Good', true, card)).toBe('Your Good rating is undone. That card is still due.');
    expect(undoneNote('Again', false, card)).toBe('Your Again rating is undone.');
  });
});
