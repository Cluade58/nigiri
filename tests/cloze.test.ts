// R-C3 Cloze subset (D152, D154; mockups/r-c3-plan.md §1–§9 and the unit tests listed under its acceptance checks):
// the one parser (blanksOf), Make blank, faces, saveCards, the edit sheet's save, backup formats 1/2/3, the
// self-repair, Dexie version 2 → 3 and 1 → 3, the §7 count fixture and the duplicate key. Vitest, fake-indexeddb and
// the real pinned ts-fsrs; T0 = 2026-11-09T15:00Z.
import { afterEach, describe, expect, it } from 'vitest';
import { Dexie } from 'dexie';
import { Rating } from 'ts-fsrs';
import { BACKUP_FORMAT, checkBackup, exportBackup, exportBackupText, readAll, restoreBackup } from '../src/lib/backup';
import { GAP, KEY_LINE, blankAt, blankNumbers, blanksOf, clozeRow, makeBlank, previewLine, saveLine, sheetReserve, touchesBlank, unblank } from '../src/lib/cloze';
import { DB_VERSION, V1_STORES, V2_STORES, createDb, type Card, type NigiriDb, type Note } from '../src/lib/db';
import { faceOf, noteProblem, noteRows, slotsOf } from '../src/lib/notes';
import { questionKey } from '../src/lib/quality';
import { activeCards } from '../src/lib/queue';
import { needsRepair, planRepair, repairNotes } from '../src/lib/repair';
import { ClozeError, addCard, saveCards, saveNoteText, saveRating, snapshotOf } from '../src/lib/saves';
import { SCHED_KEYS, newCardFields } from '../src/lib/scheduler';
import { loadSnapshot, notesTodayOf } from '../src/lib/snapshot';
import { stageCounts, stageTotal } from '../src/lib/stages';
import { deckNewCardShare, fitCheck } from '../src/lib/testMode';
import { localDayKey } from '../src/lib/time';
import { XP_PER_CARD, xpOf } from '../src/lib/xp';
import { DAY, MIN, SEC, T0, at, putDeck, scheduler } from './helpers';

const open: Dexie[] = [];
afterEach(() => {
  while (open.length) open.pop()!.close();
});
let n = 0;
const dbName = () => `nigiri-rc3-${Date.now()}-${n++}`;
async function fresh(name = dbName()): Promise<NigiriDb> {
  const db = createDb(name);
  await db.open();
  open.push(db);
  return db;
}
const problemOf = (front: string) => blanksOf(front).problem?.kind ?? null;

// ---------- The parser (§3): every row, numbers, order ----------

describe('blanksOf: the one parser', () => {
  it('a front with blanks: their numbers, words and markup, in text order; cards in number order', () => {
    const f = 'The {{c3::powerhouse}} is the {{c1::mitochondria}}';
    const p = blanksOf(f);
    expect(p.problem).toBeNull();
    expect(p.starts).toBe(2);
    expect(p.blanks.map((b) => [b.n, b.words, f.slice(b.start, b.end)])).toEqual([
      [3, 'powerhouse', '{{c3::powerhouse}}'],
      [1, 'mitochondria', '{{c1::mitochondria}}'],
    ]);
    expect(blankNumbers(f)).toEqual([1, 3]);
    expect(slotsOf({ kind: 'cloze', front: f })).toEqual(['c1', 'c3']);
  });

  it.each([
    ['nested', 'a {{c1::b {{c2::c}} d}}', 'nested'],
    ['a bare {{ inside a blank is nested too', 'x {{c1::a {{ b}}', 'nested'],
    ['empty words', 'x {{c1::   }}', 'empty'],
    ['a line break in the words', 'x {{c1::a\nb}}', 'lines'],
    ['a blank across list items', '- x {{c1::a\n- b}}', 'lines'],
    ['the whole front', '{{c1::Paris}}', 'whole'],
    ['only punctuation outside it', '{{c1::Paris}} ?!', 'whole'],
    ['bold words', 'x {{c1::**a**}}', 'bold'],
    ['inside a bold pair on its line', '**x {{c1::a}} y**', 'bold'],
    ['made bold', '**{{c1::a}}** z', 'bold'],
    ['a hint', 'x {{c1::a::hint}}', 'hint'],
    ['not closed', 'x {{c1::a', 'unclosed'],
    ['number 0', 'x {{c0::a}}', 'range'],
    ['number 100', 'x {{c100::a}}', 'range'],
    ['a leading zero', 'x {{c01::a}}', 'range'],
    ['a number twice', 'x {{c2::a}} {{c2::b}}', 'repeat'],
    ['six blanks', [1, 2, 3, 4, 5, 6].map((i) => `w {{c${i}::${i}}}`).join(' '), 'cap'],
  ] as const)('refuses %s', (_name, front, kind) => {
    expect(problemOf(front)).toBe(kind);
  });

  it('accepts: a blank in one list item, c99, bold beside a blank, two blanks that ask each other, Extra not needed', () => {
    for (const f of ['- one {{c1::a}}\n- two', 'x {{c99::a}}', '**bold** {{c1::a}} **more**', '{{c1::a}}{{c2::b}}', 'five {{c1::5}}']) expect(problemOf(f), f).toBeNull();
  });

  it('no blank start: Basic text, a bare {{ is literal; a half-typed blank is counted (the Save label never flickers)', () => {
    expect(blanksOf('What is {{ this?')).toEqual({ starts: 0, blanks: [], problem: null });
    expect(blanksOf('Paris is in {{c1::Fr').starts).toBe(1);
    expect(blanksOf('Paris is in {{c1::Fr').problem?.kind).toBe('unclosed');
    expect(blanksOf('{{c::x}} and {{c1:x}}').starts).toBe(0);
  });

  it('the repeat line names the number; the cap line the count; problems point at the markup', () => {
    const rep = blanksOf('x {{c2::a}} {{c2::b}}');
    expect(saveLine(rep.problem!)).toBe('Not saved: two blanks are both c2. Give each its own number.');
    expect(rep.problem!.at).toEqual([12, 21]);
    const six = blanksOf([1, 2, 3, 4, 5, 6].map((i) => `w {{c${i}::${i}}}`).join(' '));
    expect(saveLine(six.problem!)).toBe('Not saved: a front can have up to 5 blanks. This one has 6.');
    expect(previewLine(blanksOf('x {{c1::a').problem!)).toBe("Can't preview: a blank isn't closed. End it with }}.");
    expect(saveLine({ kind: 'zero' })).toBe('Not saved: keep at least one blank in the front.');
    expect(saveLine({ kind: 'locked' })).toBe("Not saved: here you can only change a blank's words. Add or remove blanks from the deck page.");
    expect(saveLine({ kind: 'gain' })).toBe("Not saved: blanks can't be added to this card. Write it again on Add card.");
  });
});

// ---------- Make blank (§1, §11.1, §11.4) ----------

describe('makeBlank', () => {
  const sel = (value: string, words: string, from = 0) => {
    const start = value.indexOf(words, from);
    return { value, start, end: start + words.length };
  };

  it('wraps the selection as c1 and leaves the words selected inside the markup; the first blank says Back is Extra', () => {
    const r = makeBlank(sel('Mitochondria make ATP', 'Mitochondria'));
    expect(r.ok && r.edit).toEqual({ value: '{{c1::Mitochondria}} make ATP', start: 6, end: 18, message: 'Blank made. Back is now Extra, and optional.' });
    const r2 = makeBlank(sel('{{c1::Mitochondria}} make ATP', 'ATP'));
    expect(r2.ok && r2.edit.value).toBe('{{c1::Mitochondria}} make {{c2::ATP}}');
    expect(r2.ok && r2.edit.message).toBe('Blank made. 2 blanks.');
  });

  it('trims outer spaces and a leading "- "', () => {
    const r = makeBlank({ value: 'Cells make  ATP  here', start: 10, end: 17 });
    expect(r.ok && r.edit.value).toBe('Cells make  {{c1::ATP}}  here');
    const list = '- item one\n- two';
    const r2 = makeBlank({ value: list, start: 0, end: 10 });
    expect(r2.ok && r2.edit.value).toBe('- {{c1::item one}}\n- two');
  });

  it('numbers from 1 + the highest in the field and the stored slots (never reusing one this edit removed)', () => {
    const r = makeBlank(sel('{{c2::a}} b c', 'c', 10), [4]);
    expect(r.ok && r.edit.value).toBe('{{c2::a}} b {{c5::c}}');
    const r2 = makeBlank(sel('{{c2::a}} b c', 'c', 10));
    expect(r2.ok && r2.edit.value).toBe('{{c2::a}} b {{c3::c}}');
  });

  it('inside or exactly over a blank: removes it, keeping its words selected; the spoken line counts what is left', () => {
    const v = '{{c1::Mitochondria}} make {{c2::ATP}}';
    const caret = v.indexOf('ATP') + 1;
    const r = makeBlank({ value: v, start: caret, end: caret });
    expect(r.ok && r.edit).toEqual({ value: '{{c1::Mitochondria}} make ATP', start: 26, end: 29, message: 'Blank removed. 1 blank.' });
    const over = makeBlank({ value: '{{c1::Mitochondria}} make ATP', start: 0, end: 20 });
    expect(over.ok && over.edit).toEqual({ value: 'Mitochondria make ATP', start: 0, end: 12, message: 'Blank removed. Extra is Back again, and needed.' });
    // The edit sheet, where Back is always Extra and a front with no blank can't save (UI-CRIT-20A).
    const sheet = makeBlank({ value: '{{c1::Mitochondria}} make ATP', start: 0, end: 20 }, [], true);
    expect(sheet.ok && sheet.edit.message).toBe('Blank removed. Keep at least one blank to save.');
    expect(blankAt({ value: v, start: caret, end: caret })?.n).toBe(2);
    expect(blankAt({ value: v, start: 0, end: 0 })).toBeNull();
  });

  it('refuses, changing nothing: nothing selected, only spaces, part of a blank, a line break, bold, ::, braces, no words left, one past the max', () => {
    const v = 'Cells make {{c1::ATP}} in **mitochondria**\nsecond line';
    const cases: [ReturnType<typeof sel> | { value: string; start: number; end: number }, string][] = [
      [{ value: v, start: 3, end: 3 }, 'nothing'],
      [{ value: 'a   b', start: 1, end: 4 }, 'empty'],
      [{ value: v, start: v.indexOf('make'), end: v.indexOf('ATP') + 1 }, 'overlap'],
      [{ value: v, start: v.indexOf('in'), end: v.indexOf('second') + 3 }, 'lines'],
      [sel(v, 'mitochondria'), 'bold'],
      [sel(v, '**mitochondria**'), 'bold'],
      [sel('see a::b here', 'a::b'), 'hint'],
      [sel('see a}}b here', 'a}}b'), 'nested'],
      [{ value: 'Paris', start: 0, end: 5 }, 'whole'],
      [sel([1, 2, 3, 4, 5].map((i) => `w {{c${i}::${i}}}`).join(' ') + ' more', 'more'), 'cap'],
    ];
    for (const [state, reason] of cases) expect(makeBlank(state), reason).toEqual({ ok: false, reason });
    expect(KEY_LINE.cap).toBe('A front can have up to 5 blanks. Put the rest on a new card.');
    // UI-CRIT-20A (D155(3)): the lines that had builder's wording.
    expect(KEY_LINE.nested).toBe("A blank can't contain {{ or }}. Select words without them.");
    expect(KEY_LINE.range).toBe('Blank numbers stop at c99. Put this blank on a new card.');
    expect(KEY_LINE.bold).toBe("A blank can't be bold or inside bold. Remove the ** first.");
    expect(KEY_LINE.boldBlank).toBe("A blank can't be bold. Select words outside it.");
    expect(makeBlank(sel('a {{c99::b}} c', 'c', 12))).toEqual({ ok: false, reason: 'range' });
  });

  it('D155(2) Add card: 1 + the highest number in the field only, so a cleared Front starts at c1 again', () => {
    // Nothing reserved on Add card (an unsaved card has nothing stored to protect).
    const next = makeBlank(sel('{{c5::a}} b c', 'c', 9));
    expect(next.ok && next.edit.value).toBe('{{c5::a}} b {{c6::c}}');
    // Front cleared and a new sentence written: c1, not c7.
    const again = makeBlank(sel('Osmosis moves water', 'water'));
    expect(again.ok && again.edit.value).toBe('Osmosis moves {{c1::water}}');
    // A blank removed and made again in the same Front takes its number back (no high-water mark).
    const two = '{{c1::a}} b {{c2::c}}';
    const removed = makeBlank({ value: two, start: two.indexOf('::c') + 2, end: two.indexOf('::c') + 3 });
    expect(removed.ok && removed.edit.value).toBe('{{c1::a}} b c');
    const remade = makeBlank(sel('{{c1::a}} b c', 'c', 9));
    expect(remade.ok && remade.edit.value).toBe('{{c1::a}} b {{c2::c}}');
  });

  it('D152 edit sheet: above the stored slots and every number this edit has used (sheetReserve)', () => {
    // Stored c1 and c3 (c2 was removed in an earlier, saved edit): the field holds both.
    let held = sheetReserve(0, '{{c1::a}} b {{c3::c}} d', ['c1', 'c3']);
    expect(held).toBe(3);
    // This edit removes c3: its number stays held, so the next blank is c4, never c3 again in this edit.
    held = sheetReserve(held, '{{c1::a}} b c d');
    expect(held).toBe(3);
    const r = makeBlank(sel('{{c1::a}} b c d', 'd', 10), [held]);
    expect(r.ok && r.edit.value).toBe('{{c1::a}} b c {{c4::d}}');
    held = sheetReserve(held, r.ok ? r.edit.value : '');
    expect(held).toBe(4);
    // Removing c4 again and making another: c5 (the field alone would give c2).
    const again = makeBlank(sel('{{c1::a}} b c d', 'c', 9), [sheetReserve(held, '{{c1::a}} b c d')]);
    expect(again.ok && again.edit.value).toBe('{{c1::a}} b {{c5::c}} d');
    // A stored slot the front no longer shows (a mismatch the repair leaves alone) is still reserved.
    expect(sheetReserve(0, '{{c1::a}} b', ['c1', 'c7'])).toBe(7);
  });

  it('Bold touches a blank: refused (its selection or caret in one)', () => {
    const v = 'x {{c1::ATP}} y';
    expect(touchesBlank({ value: v, start: 9, end: 9 })).toBe(true);
    expect(touchesBlank({ value: v, start: 0, end: 3 })).toBe(true);
    expect(touchesBlank({ value: v, start: 0, end: 1 })).toBe(false);
  });
});

// ---------- Faces, rows, the duplicate key ----------

describe('faceOf for a Cloze card', () => {
  const note = { front: 'The {{c1::mitochondria}} makes {{c2::ATP}}.', back: 'From cell biology' };
  it('asks its own blank as the gap, shows the other as its words, answers with its words and Extra', () => {
    expect(faceOf(note, 'c1')).toEqual({ prompt: `The ${GAP} makes ATP.`, answer: 'mitochondria', extra: 'From cell biology', cloze: true });
    expect(faceOf(note, 'c2')).toEqual({ prompt: `The mitochondria makes ${GAP}.`, answer: 'ATP', extra: 'From cell biology', cloze: true });
    expect(faceOf({ ...note, back: '' }, 'c2').extra).toBeUndefined();
  });
  it('rows: every blank as […] (GAP) and the words in sentence order; the duplicate key keeps the words', () => {
    expect(clozeRow(note.front)).toEqual({ prompt: `The ${GAP} makes ${GAP}.`, words: 'mitochondria, ATP' });
    expect(unblank(note.front)).toBe('The mitochondria makes ATP.');
    expect(questionKey('{{c1::Mitochondria}} make **ATP**')).toBe(questionKey('Mitochondria make ATP'));
  });
});

// ---------- saveCards (§2) ----------

describe('saveCards with a Cloze draft', () => {
  it('one Cloze note, one New card per blank in number order (createdAt in that order), the first card’s id the note’s; no answer mode or lists', async () => {
    const s = await scheduler();
    const db = await fresh();
    const deck = await putDeck(db);
    const res = await addCard(db, s, { id: 'n1', deckId: deck.id, front: 'A {{c2::b}} c {{c1::d}}', back: '', cloze: true, both: true, type: true, acceptBack: ['x'] }, T0);
    expect(res.status).toBe('added');
    expect(res.count).toBe(2);
    expect(res.note).toEqual({ id: 'n1', deckId: deck.id, kind: 'cloze', front: 'A {{c2::b}} c {{c1::d}}', back: '', createdAt: new Date(T0.getTime() - 1) });
    expect(res.cards.map((c) => [c.slot, c.createdAt.getTime() - T0.getTime(), c.reps, c.dueAt.getTime() === T0.getTime()])).toEqual([
      ['c1', -1, 0, true],
      ['c2', 0, 0, true],
    ]);
    expect(res.cards[0].id).toBe('n1');
    expect(res.cards[1].id).not.toBe('n1');
    for (const c of res.cards) expect(c.cardId).toBe(c.id);
    // A double tap: the same draft again is a retry, nothing written.
    const again = await addCard(db, s, { id: 'n1', deckId: deck.id, front: 'A {{c2::b}} c {{c1::d}}', back: '', cloze: true }, at(SEC));
    expect(again.status).toBe('already');
    expect(await db.notes.count()).toBe(1);
    expect(await db.cards.count()).toBe(2);
  });

  it('a front that won’t parse throws ClozeError and saves nothing; Paste (no cloze flag) keeps markup as Basic text', async () => {
    const s = await scheduler();
    const db = await fresh();
    const deck = await putDeck(db);
    const err = await saveCards(db, s, [{ id: 'x', deckId: deck.id, front: 'x {{c1::a', back: '', cloze: true }], T0).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ClozeError);
    expect((err as ClozeError).refusal.kind).toBe('unclosed');
    expect(await db.notes.count()).toBe(0);
    const pasted = await saveCards(db, s, [{ id: 'p', deckId: deck.id, front: '{{c1::a}} b', back: 'c' }], T0, { origin: 'paste' });
    expect(pasted.results[0].note.kind).toBe('basic');
    expect(pasted.results[0].cards.map((c) => c.slot)).toEqual(['fwd']);
  });

  it('the Basic and Reverse paths are byte-identical to before (same keys, values and order)', async () => {
    const s = await scheduler();
    const db = await fresh();
    const deck = await putDeck(db);
    const res = await saveCards(db, s, [{ id: 'b', deckId: deck.id, front: ' Osmosis ', back: 'Water' }, { id: 'r', deckId: deck.id, front: 'F', back: 'R', both: true }], T0);
    const [b, r] = res.results;
    const card = (id: string, noteId: string, slot: 'fwd' | 'rev', createdAt: Date) => ({
      ...newCardFields(s, id, T0),
      id,
      deckId: deck.id,
      noteId,
      slot,
      createdAt,
      suspendedAt: null,
      flaggedAt: null,
      suspendedSpans: [],
    });
    expect(JSON.stringify(b.note)).toBe(JSON.stringify({ id: 'b', deckId: deck.id, kind: 'basic', front: 'Osmosis', back: 'Water', createdAt: at(-2) }));
    expect(JSON.stringify(b.cards)).toBe(JSON.stringify([card('b', 'b', 'fwd', at(-2))]));
    expect(JSON.stringify(r.note)).toBe(JSON.stringify({ id: 'r', deckId: deck.id, kind: 'reverse', front: 'F', back: 'R', createdAt: at(-1) }));
    expect(JSON.stringify(r.cards)).toBe(JSON.stringify([card('r', 'r', 'fwd', at(-1)), card(r.cards[1].id, 'r', 'rev', T0)]));
    // A Basic draft with an empty back is still refused.
    await expect(saveCards(db, s, [{ id: 'e', deckId: deck.id, front: 'x', back: ' ' }], T0)).rejects.toThrow('The back is empty.');
  });
});

// ---------- The edit sheet's save (§5) ----------

describe('saveNoteText on a Cloze note', () => {
  async function setup() {
    const s = await scheduler();
    const db = await fresh();
    const deck = await putDeck(db);
    await saveCards(db, s, [{ id: 'n', deckId: deck.id, front: 'The {{c1::mitochondria}} makes {{c2::ATP}} from {{c3::glucose}}', back: 'Bio', cloze: true }], at(-DAY));
    const cards = await db.cards.where('noteId').equals('n').toArray();
    const c2 = cards.find((c) => c.slot === 'c2')!;
    // c2 is reviewed twice.
    let r = await saveRating(db, s, snapshotOf(c2), Rating.Good, at(-DAY + MIN));
    if (r.status !== 'saved') throw new Error();
    r = await saveRating(db, s, snapshotOf(r.card), Rating.Good, r.card.dueAt);
    if (r.status !== 'saved') throw new Error();
    return { s, db, deck };
  }
  const json = async (db: NigiriDb) => JSON.stringify(await readAll(db));

  it('kept blanks: only the words change, every card byte-identical', async () => {
    const { s, db } = await setup();
    const before = JSON.stringify(await db.cards.toArray());
    const res = await saveNoteText(db, s, 'n', { front: 'The {{c1::mitochondrion}} makes {{c2::ATP}} from {{c3::sugar}}', back: '' }, T0);
    expect(res.status).toBe('saved');
    expect(JSON.stringify(await db.cards.toArray())).toBe(before);
    expect((await db.notes.get('n'))!.front).toBe('The {{c1::mitochondrion}} makes {{c2::ATP}} from {{c3::sugar}}');
    expect((await db.notes.get('n'))!.back).toBe('');
  });

  it('removing a reviewed blank asks first, rechecks the count in the save, then deletes only that card and its reviews', async () => {
    const { s, db } = await setup();
    const front = 'The {{c1::mitochondria}} makes ATP from {{c3::glucose}}';
    const before = await json(db);
    const ask = await saveNoteText(db, s, 'n', { front, back: 'Bio' }, T0);
    expect(ask).toEqual({ status: 'confirm', reviews: 2, removed: ['ATP'] });
    expect(await json(db)).toBe(before);
    // Rated again in another tab: the confirm's 2 is now too few, so it asks again with 3.
    const c2 = (await db.cards.where('noteId').equals('n').toArray()).find((c) => c.slot === 'c2')!;
    await saveRating(db, s, snapshotOf(c2), Rating.Good, c2.dueAt);
    expect(await saveNoteText(db, s, 'n', { front, back: 'Bio', removedReviews: 2 }, T0)).toEqual({ status: 'confirm', reviews: 3, removed: ['ATP'] });
    const others = JSON.stringify((await db.cards.toArray()).filter((c) => c.slot !== 'c2'));
    const done = await saveNoteText(db, s, 'n', { front, back: 'Bio', removedReviews: 3 }, T0);
    expect(done.status).toBe('saved');
    expect(await db.cards.get(c2.id)).toBeUndefined();
    expect(await db.reviews.where('cardId').equals(c2.id).count()).toBe(0);
    expect(JSON.stringify(await db.cards.toArray())).toBe(others);
  });

  it('removing a blank with no reviews needs no confirm; adding one makes a New card with the next number', async () => {
    const { s, db } = await setup();
    const res = await saveNoteText(db, s, 'n', { front: 'The {{c1::mitochondria}} makes {{c2::ATP}} from glucose in {{c4::cells}}', back: 'Bio' }, T0);
    expect(res.status).toBe('saved');
    const cards = await db.cards.where('noteId').equals('n').toArray();
    expect(cards.map((c) => c.slot).sort()).toEqual(['c1', 'c2', 'c4']);
    const c4 = cards.find((c) => c.slot === 'c4')!;
    expect([c4.reps, c4.createdAt.getTime(), c4.dueAt.getTime(), c4.cardId === c4.id]).toEqual([0, T0.getTime(), T0.getTime(), true]);
  });

  it('zero blanks and broken markup are refused with nothing written; Extra may be empty; no answer mode is ever set', async () => {
    const { s, db } = await setup();
    const before = await json(db);
    for (const [front, kind] of [
      ['The mitochondria makes ATP', 'zero'],
      ['The {{c1::mitochondria makes {{c2::ATP}}', 'nested'],
      ['The {{c1::mitochondria}} makes {{c1::ATP}}', 'repeat'],
    ] as const) {
      const err = await saveNoteText(db, s, 'n', { front, back: '' }, T0).catch((e: unknown) => e);
      expect(err, front).toBeInstanceOf(ClozeError);
      expect((err as ClozeError).refusal.kind, front).toBe(kind);
      expect(await json(db), front).toBe(before);
    }
    await saveNoteText(db, s, 'n', { front: 'The {{c1::mitochondria}} makes {{c2::ATP}} from {{c3::glucose}}', back: '', type: true, acceptBack: ['x'] }, T0);
    const note = (await db.notes.get('n'))!;
    expect('answerMode' in note || 'acceptBack' in note).toBe(false);
  });

  it('review mode: rewording is fine; adding, removing or breaking a blank is refused (locked)', async () => {
    const { s, db } = await setup();
    expect((await saveNoteText(db, s, 'n', { front: 'The {{c1::mitochondria}} makes {{c2::adenosine triphosphate}} from {{c3::glucose}}', back: 'Bio', reviewMode: true }, T0)).status).toBe('saved');
    const before = await json(db);
    for (const front of ['The {{c1::mitochondria}} makes ATP from {{c3::glucose}}', 'The {{c1::mitochondria}} makes {{c2::ATP}} from {{c3::glucose}} {{c4::x}}', 'The {{c1::mitochondria makes']) {
      const err = await saveNoteText(db, s, 'n', { front, back: 'Bio', reviewMode: true }, T0).catch((e: unknown) => e);
      expect((err as ClozeError).refusal.kind, front).toBe('locked');
      expect(await json(db), front).toBe(before);
    }
  });

  it('a note deleted elsewhere is missing; a Basic card gaining blank markup is refused, one that already had braces still edits', async () => {
    const { s, db, deck } = await setup();
    expect(await saveNoteText(db, s, 'gone', { front: 'x {{c1::a}}', back: '' }, T0)).toEqual({ status: 'missing' });
    await saveCards(db, s, [{ id: 'b', deckId: deck.id, front: 'Osmosis', back: 'Water' }, { id: 'p', deckId: deck.id, front: 'Pasted {{c1::x}}', back: 'y' }], T0, { origin: 'paste' });
    const err = await saveNoteText(db, s, 'b', { front: '{{c1::Osmosis}} is', back: 'Water' }, T0).catch((e: unknown) => e);
    expect((err as ClozeError).refusal.kind).toBe('gain');
    expect((await db.notes.get('b'))!.front).toBe('Osmosis');
    expect((await saveNoteText(db, s, 'p', { front: 'Pasted {{c1::x}} again', back: 'y' }, T0)).status).toBe('saved');
  });
});

// ---------- Backup formats (§8) ----------

describe('backup format 3', () => {
  async function filled() {
    const s = await scheduler();
    const db = await fresh();
    const deck = await putDeck(db);
    await saveCards(db, s, [{ id: 'z', deckId: deck.id, front: 'The {{c1::mitochondria}} makes {{c2::ATP}}', back: 'Bio', cloze: true }, { id: 'b', deckId: deck.id, front: 'Osmosis', back: 'Water' }], at(-DAY));
    const c1 = (await db.cards.where('noteId').equals('z').toArray()).find((c) => c.slot === 'c1')!;
    await saveRating(db, s, snapshotOf(c1), Rating.Good, at(-DAY + MIN));
    return { db, deck };
  }

  it('is always written, and round-trips exactly', async () => {
    const { db } = await filled();
    expect(BACKUP_FORMAT).toBe(3);
    const text = await exportBackupText(db, T0);
    expect(JSON.parse(text).format).toBe(3);
    const other = await fresh();
    const res = await restoreBackup(other, text);
    expect(res.ok).toBe(true);
    // Every record value-equal (Restore builds each record in its own key order).
    expect(await readAll(other)).toEqual(await readAll(db));
    // And a second export of the restored copy is the same file, apart from nothing (same exportedAt).
    expect(await exportBackupText(other, T0)).toBe(await exportBackupText(await (async () => {
      const again = await fresh();
      await restoreBackup(again, text);
      return again;
    })(), T0));
  });

  it('format 1 and format 2 fixtures still restore (kinds tied to their format)', async () => {
    const { db } = await filled();
    const file = await exportBackup(db, T0);
    const basicOnly = { ...file, notes: file.notes.filter((x) => x.kind !== 'cloze'), cards: file.cards.filter((c) => c.noteId !== 'z'), reviews: [] };
    const two = await restoreBackup(await fresh(), JSON.stringify({ ...basicOnly, format: 2 }));
    expect(two.ok).toBe(true);
    const v1Card = { ...basicOnly.cards[0], front: 'Osmosis', back: 'Water' } as Record<string, unknown>;
    delete v1Card.noteId;
    delete v1Card.slot;
    const one = await restoreBackup(await fresh(), JSON.stringify({ ...basicOnly, format: 1, notes: undefined, cards: [v1Card] }));
    expect(one.ok).toBe(true);
    if (one.ok) expect(one.data.notes.map((x) => [x.id, x.kind])).toEqual([[basicOnly.cards[0].id, 'basic']]);
  });

  type F = { format: number; notes: Note[]; cards: Card[]; reviews: unknown[] };
  it.each<[string, (f: F) => void, string]>([
    ['a Cloze note in a format 2 file', (f) => (f.format = 2), "A card has a setting Nigiri doesn't know."],
    ['a blank card in a format 2 file', (f) => ((f.format = 2), (f.notes = f.notes.filter((x) => x.kind !== 'cloze')), (f.cards = f.cards.filter((c) => c.noteId !== 'z')), (f.reviews = []), (f.cards[0].slot = 'c1')), "A card has a setting Nigiri doesn't know."],
    ['a card for a blank the front doesn’t have', (f) => (f.cards.find((c) => c.slot === 'c2')!.slot = 'c3'), "A card in this backup doesn't match the blanks in its front."],
    ['a blank with no card', (f) => (f.notes.find((x) => x.kind === 'cloze')!.front += ' {{c4::more}}'), "A card in this backup doesn't match the blanks in its front."],
    ['a nested blank', (f) => (f.notes.find((x) => x.kind === 'cloze')!.front = 'The {{c1::mito {{c2::ATP}} x}}'), "A card's blanks in this backup can't be read."],
    ['two cards for one blank', (f) => (f.cards.find((c) => c.slot === 'c2')!.slot = 'c1'), 'This backup lists the same card twice.'],
    ['a Cloze note with an answer mode', (f) => (f.notes.find((x) => x.kind === 'cloze')!.answerMode = 'type'), "A card has a setting Nigiri doesn't know."],
    ['slot c100', (f) => (f.cards.find((c) => c.slot === 'c2')!.slot = 'c100' as never), "A card has a setting Nigiri doesn't know."],
  ])('refuses %s, changing nothing', async (_name, mutate, message) => {
    const { db } = await filled();
    const f = JSON.parse(await exportBackupText(db, T0)) as F;
    mutate(f);
    const target = await fresh();
    await restoreBackup(target, await exportBackupText(db, T0));
    const before = JSON.stringify(await readAll(target));
    const res = await restoreBackup(target, JSON.stringify(f));
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.message).toBe(message);
    expect(JSON.stringify(await readAll(target))).toBe(before);
  });
});

// ---------- The self-repair (§8) ----------

describe('repair learns Cloze notes', () => {
  async function cloze() {
    const s = await scheduler();
    const db = await fresh();
    const deck = await putDeck(db);
    await saveCards(db, s, [{ id: 'z', deckId: deck.id, front: 'The {{c1::mitochondria}} makes {{c2::ATP}} from {{c3::glucose}}', back: '', cloze: true }], T0);
    return { s, db, deck };
  }

  it('clean: needsRepair is false and two runs write nothing', async () => {
    const { db } = await cloze();
    expect(needsRepair(await db.notes.toArray(), await db.cards.toArray())).toBe(false);
    expect((await repairNotes(db)).changed).toBe(false);
    expect((await repairNotes(db)).changed).toBe(false);
  });

  it('a blank left without its card loses its markup and keeps its words; then it’s clean', async () => {
    const { db } = await cloze();
    const c2 = (await db.cards.toArray()).find((c) => c.slot === 'c2')!;
    await db.cards.delete(c2.id); // what only a build from before R-C1 could do
    expect(needsRepair(await db.notes.toArray(), await db.cards.toArray())).toBe(true);
    const before = JSON.stringify(await db.cards.toArray());
    const res = await repairNotes(db);
    expect([res.notesPut, res.cardsPut, res.notesDeleted]).toEqual([1, 0, 0]);
    expect((await db.notes.get('z'))!.front).toBe('The {{c1::mitochondria}} makes ATP from {{c3::glucose}}');
    expect(JSON.stringify(await db.cards.toArray())).toBe(before);
    expect(noteProblem(await db.notes.toArray(), await db.cards.toArray())).toBeNull();
    expect(needsRepair(await db.notes.toArray(), await db.cards.toArray())).toBe(false);
    expect((await repairNotes(db)).changed).toBe(false);
  });

  it('a Cloze card with version 1 text fields loses them (the note’s text wins); (d) and (e) never touch a Cloze note', async () => {
    const { db } = await cloze();
    const c1 = (await db.cards.toArray()).find((c) => c.slot === 'c1')!;
    await db.cards.put({ ...c1, front: 'old', back: 'text' } as unknown as Card);
    await repairNotes(db);
    const after = (await db.cards.get(c1.id))!;
    expect('front' in after || 'back' in after).toBe(false);
    expect(JSON.stringify(after)).toBe(JSON.stringify(c1));
    expect((await db.notes.get('z'))!.front).toBe('The {{c1::mitochondria}} makes {{c2::ATP}} from {{c3::glucose}}');
    expect((await db.notes.get('z'))!.kind).toBe('cloze');
  });

  it('a mismatch no build can make is left alone (never flagged, so nothing re-reads in a loop); Restore refuses it', async () => {
    const { db } = await cloze();
    const c3 = (await db.cards.toArray()).find((c) => c.slot === 'c3')!;
    await db.cards.update(c3.id, { slot: 'c7' });
    const notes = await db.notes.toArray();
    const cards = await db.cards.toArray();
    expect(needsRepair(notes, cards)).toBe(false);
    expect(planRepair(await db.decks.toArray(), notes, cards)).toEqual({ putNotes: [], deleteNotes: [], putCards: [] });
    expect(noteProblem(notes, cards)?.kind).toBe('blank-mismatch');
  });
});

// ---------- Dexie version 3 (§8, D152) ----------

describe('Dexie version 3: same stores, no upgrade', () => {
  it('a version 2 database opens at 30 with every record byte-identical', async () => {
    const s = await scheduler();
    const name = dbName();
    const v2 = new Dexie(name);
    v2.version(1).stores({ ...V1_STORES });
    v2.version(2).stores({ ...V2_STORES });
    await v2.open();
    const deck = { id: 'd', name: 'Biology', colour: 'green' as const, createdAt: at(-DAY) };
    const notes: Note[] = [
      { id: 'b', deckId: 'd', kind: 'basic', front: '  x ', back: 'y\n', createdAt: at(-DAY), origin: 'paste' },
      { id: 'r', deckId: 'd', kind: 'reverse', front: 'F', back: 'R', createdAt: at(-DAY), answerMode: 'type', acceptBack: ['r'] },
    ];
    const cards: Card[] = [
      { ...newCardFields(s, 'b', at(-DAY)), id: 'b', deckId: 'd', noteId: 'b', slot: 'fwd', createdAt: at(-DAY), suspendedAt: at(-MIN), flaggedAt: null, suspendedSpans: [{ from: at(-2 * DAY), to: at(-DAY) }] },
      { ...newCardFields(s, 'r', at(-DAY)), id: 'r', deckId: 'd', noteId: 'r', slot: 'fwd', createdAt: at(-DAY) },
      { ...newCardFields(s, 'r2', at(-DAY)), id: 'r2', deckId: 'd', noteId: 'r', slot: 'rev', createdAt: at(-DAY) },
    ];
    await v2.table('decks').add(deck);
    await v2.table('notes').bulkAdd(notes);
    await v2.table('cards').bulkAdd(cards);
    await v2.table('reviews').add({ id: 'rv', cardId: 'b', deckId: 'd', rating: 3, reviewTime: at(-DAY), ...Object.fromEntries(SCHED_KEYS.filter((k) => k !== 'reps' && k !== 'lapses' && k !== 'cardId' && k !== 'stabilityFast').map((k) => [k, (cards[0] as unknown as Record<string, unknown>)[k]])), stabilityFast: 0 });
    await v2.table('tests').add({ deckId: 'd', date: localDayKey(T0) });
    await v2.table('settings').add({ id: 'settings', minutesPerDay: 25, lastWhatsNewSeen: null, dailyGoalXp: 100, subjects: ['Biology'] });
    const dump = async (d: Dexie) => JSON.stringify(await Promise.all(['decks', 'notes', 'cards', 'reviews', 'tests', 'settings'].map((t) => d.table(t).toArray())));
    const before = await dump(v2);
    const structured = await Promise.all(['decks', 'notes', 'cards', 'reviews', 'tests', 'settings'].map((t) => v2.table(t).toArray()));
    v2.close();
    const db = await fresh(name);
    expect(DB_VERSION).toBe(3);
    expect(db.backendDB().version).toBe(30);
    expect([...db.backendDB().objectStoreNames].sort()).toEqual(Object.keys(V2_STORES).sort());
    expect(await dump(db)).toBe(before);
    expect(await Promise.all(['decks', 'notes', 'cards', 'reviews', 'tests', 'settings'].map((t) => db.table(t).toArray()))).toEqual(structured);
  });

  it('a version 1 database opens at 30 with exactly what the version 2 upgrade wrote (fromV1)', async () => {
    const s = await scheduler();
    const name = dbName();
    const v1 = new Dexie(name);
    v1.version(1).stores({ ...V1_STORES });
    await v1.open();
    const card = { ...newCardFields(s, 'c', at(-DAY)), id: 'c', deckId: 'd', front: 'Osmosis', back: 'Water', createdAt: at(-DAY) };
    await v1.table('decks').add({ id: 'd', name: 'Biology', colour: 'green', createdAt: at(-DAY) });
    await v1.table('cards').add(card);
    v1.close();
    const db = await fresh(name);
    expect(db.backendDB().version).toBe(30);
    expect(await db.notes.toArray()).toEqual([{ id: 'c', deckId: 'd', kind: 'basic', front: 'Osmosis', back: 'Water', createdAt: at(-DAY) }]);
    const { front: _f, back: _b, ...rest } = card;
    expect([_f, _b]).toEqual(['Osmosis', 'Water']);
    expect(await db.cards.toArray()).toEqual([{ ...rest, noteId: 'c', slot: 'fwd' }]);
  });
});

// ---------- §7's count fixture ----------

describe('§7 counts: 1 Cloze note with 3 blanks + 1 Basic + 1 Reverse', () => {
  it('cards 6, rows 3, writing XP 45, fit check 120 s, unseen 6, stage totals 6, export 3 notes / 6 cards', async () => {
    const s = await scheduler();
    const db = await fresh();
    const deck = await putDeck(db);
    await saveCards(
      db,
      s,
      [
        { id: 'z', deckId: deck.id, front: 'The {{c1::mitochondria}} makes {{c2::ATP}} from {{c3::glucose}}', back: '', cloze: true },
        { id: 'b', deckId: deck.id, front: 'Osmosis', back: 'Water' },
        { id: 'r', deckId: deck.id, front: 'la manzana', back: 'the apple', both: true },
      ],
      at(-MIN),
    );
    await db.tests.put({ deckId: deck.id, date: localDayKey(T0) });
    const snap = await loadSnapshot(db, T0);
    expect(snap.cards).toHaveLength(6);
    expect(noteRows(snap.notes, snap.cards)).toHaveLength(3);
    const xp = xpOf(snap.cards, [], snap.notes);
    expect(xp.writing).toBe(3 * XP_PER_CARD);
    expect(xp.writing).toBe(45);
    const fit = fitCheck([{ deckId: deck.id, cardCount: activeCards(snap.cards).length, test: snap.tests.get(deck.id) }], 15, T0);
    expect(fit.decks[0].seconds).toBe(120);
    const share = deckNewCardShare(snap.cards, snap.tests.get(deck.id), new Map(), T0, notesTodayOf(snap, T0));
    expect(share!.unseen).toBe(6);
    expect(stageTotal(stageCounts(snap.cards))).toBe(6);
    const file = await exportBackup(db, T0);
    expect([file.notes.length, file.cards.length]).toEqual([3, 6]);
    // The Save label and Preview read the same parser: 3 blank starts, 3 cards.
    expect(blanksOf(snap.notesById.get('z')!.front).starts).toBe(3);
    expect(checkBackup(JSON.stringify(file)).ok).toBe(true);
  });
});
