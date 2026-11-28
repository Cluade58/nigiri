// R-C2 (D144, D145; mockups/r-c2-plan.md §1, §5 W5, W6 and §0): what typed answers store. An answer mode and two
// Also accept lists on the note; no Dexie bump, backup still format 2; the repair's lone-'rev' swap swaps the lists;
// the edit sheet's save changes only what changed and unticking keeps the lists. Plus R-C1's carry-overs (§0):
// needsRepair's new flags, loadSnapshot's re-read after someone else's repair, Export surviving a throwing
// repair, the export line, and the test day's "Reverse cards wait a day." (W1–W4 are browser checks: j17.)
// Vitest, fake-indexeddb, the real pinned ts-fsrs; T0 = 2026-11-09T15:00Z.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Rating } from 'ts-fsrs';
import { checkBackup, exportBackupText, readAll, restoreBackup } from '../src/lib/backup';
import { DB_VERSION, type Card, type NigiriDb, type Note } from '../src/lib/db';
import { DRAFT_KEY, readDraft, writeDraft } from '../src/lib/draft';
import { compareTyped, expectedOf } from '../src/lib/answerCheck';
import { EXPORT_NEEDS_FIX, ExportCheckError, exportFailedLine, exportToFile } from '../src/lib/exportFile';
import { noteProblem } from '../src/lib/notes';
import { needsRepair, repairNotes } from '../src/lib/repair';
import { AcceptListError, EmptySideError, addCard, isRetry, saveCards, saveNoteText, saveRating, snapshotOf } from '../src/lib/saves';
import { SCHED_KEYS, newCardFields } from '../src/lib/scheduler';
import { loadSnapshot } from '../src/lib/snapshot';
import { DAY, T0, at, freshDb, putDeck, scheduler } from './helpers';

const open: NigiriDb[] = [];
afterEach(() => {
  while (open.length) open.pop()!.close();
  delete (globalThis as { localStorage?: unknown }).localStorage;
  vi.restoreAllMocks();
});
async function fresh() {
  const db = await freshDb();
  open.push(db);
  return db;
}
const json = (x: unknown) => JSON.parse(JSON.stringify(x));
const eleven = Array.from({ length: 11 }, (_, i) => `way ${i + 1}`);

describe('§1 saving a typed card (saveCards, addCard)', () => {
  it('stores answerMode and the lists trimmed, blank lines dropped; a card without them stores no such keys', async () => {
    const s = await scheduler();
    const db = await fresh();
    const deck = await putDeck(db);
    await saveCards(db, s, [
      { id: 'yes', deckId: deck.id, front: 'yes', back: 'sí', type: true, acceptBack: ['  si ', '', ' \t'], acceptFront: [] },
      { id: 'plain', deckId: deck.id, front: 'Thank you', back: 'Gracias' },
      { id: 'hidden', deckId: deck.id, front: 'Spain', back: 'España', acceptBack: ['Espana'] },
    ], T0);
    const yes = (await db.notes.get('yes'))!;
    expect(yes.answerMode).toBe('type');
    expect(yes.acceptBack).toEqual(['si']);
    expect('acceptFront' in yes).toBe(false);
    const plain = (await db.notes.get('plain'))!;
    expect(['answerMode', 'acceptBack', 'acceptFront'].some((k) => k in plain)).toBe(false);
    // Type the answer unticked with a list typed: the list is kept (hidden), the mode isn't set (D145).
    const hidden = (await db.notes.get('hidden'))!;
    expect([hidden.answerMode, hidden.acceptBack]).toEqual([undefined, ['Espana']]);
    // The cards are ordinary new cards: the mode never reaches a card.
    const card = (await db.cards.get('yes'))!;
    expect(Object.keys(card).some((k) => k.startsWith('accept') || k === 'answerMode')).toBe(false);
    // R-C3 (D152): version 3, the same stores as version 2: typed answers still need no store change.
    expect(DB_VERSION).toBe(3);
  });

  it('11 lines on either side: AcceptListError with the count, and nothing is saved', async () => {
    const s = await scheduler();
    const db = await fresh();
    const deck = await putDeck(db);
    const err = await addCard(db, s, { deckId: deck.id, front: 'a', back: 'b', type: true, acceptBack: eleven }, T0).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AcceptListError);
    expect([(err as AcceptListError).side, (err as AcceptListError).count]).toEqual(['back', 11]);
    const err2 = await addCard(db, s, { deckId: deck.id, front: 'a', back: 'b', both: true, acceptFront: [...eleven, ''] }, T0).catch((e: unknown) => e);
    expect([(err2 as AcceptListError).side, (err2 as AcceptListError).count]).toEqual(['front', 11]);
    expect(await db.notes.count()).toBe(0);
    expect(await db.cards.count()).toBe(0);
    // Ten, with blank lines among them, is fine.
    await addCard(db, s, { deckId: deck.id, front: 'a', back: 'b', type: true, acceptBack: [...eleven.slice(0, 10), '', ' '] }, T0);
    expect((await db.notes.toArray())[0].acceptBack).toHaveLength(10);
  });

  it('isRetry compares the mode and the lists: an exact retry is already; another mode or list is a new card', async () => {
    const s = await scheduler();
    const db = await fresh();
    const deck = await putDeck(db);
    const input = { id: 'd1', deckId: deck.id, front: 'yes', back: 'sí', type: true, acceptBack: ['si'] };
    await addCard(db, s, input, T0);
    const stored = (await db.notes.get('d1'))!;
    expect(isRetry(stored, input)).toBe(true);
    expect(isRetry(stored, { ...input, acceptBack: [' si ', ''] })).toBe(true);
    expect(isRetry(stored, { ...input, type: false })).toBe(false);
    expect(isRetry(stored, { ...input, acceptBack: ['si', 'sì'] })).toBe(false);
    expect((await addCard(db, s, input, at(1000))).status).toBe('already');
    const other = await addCard(db, s, { ...input, type: false }, at(2000));
    expect(other.status).toBe('added');
    expect(other.note.id).not.toBe('d1');
    expect(await db.notes.count()).toBe(2);
  });

  it('the D24 draft keeps the box and the fields’ lines as typed, and saves as it is', async () => {
    const m = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
    };
    writeDraft({ id: 'dr', deckId: 'x', front: 'yes', back: 'sí', type: true, acceptBack: [' si', '', 'sì '] });
    expect(readDraft()).toEqual({ id: 'dr', deckId: 'x', front: 'yes', back: 'sí', type: true, acceptBack: [' si', '', 'sì '] });
    // A draft from before R-C2 reads as unticked and empty.
    m.set(DRAFT_KEY, JSON.stringify({ id: 'old', deckId: 'x', front: 'a', back: 'b', acceptBack: 'not a list' }));
    expect(readDraft()).toEqual({ id: 'old', deckId: 'x', front: 'a', back: 'b' });
  });
});

describe('§1, §3 the edit sheet’s save (saveNoteText)', () => {
  async function typedNote() {
    const s = await scheduler();
    const db = await fresh();
    const deck = await putDeck(db);
    await addCard(db, s, { id: 'n', deckId: deck.id, front: 'la manzana', back: 'the apple', both: true, type: true, acceptBack: ['apple'], acceptFront: ['manzana'] }, T0);
    const fwd = (await db.cards.get('n'))!;
    await saveRating(db, s, snapshotOf(fwd), Rating.Good, at(DAY));
    return { s, db };
  }

  it('unticking Type the answer removes the mode and keeps both lists; ticking again brings them back', async () => {
    const { s, db } = await typedNote();
    const cardsBefore = json(await db.cards.toArray());
    const reviewsBefore = json(await db.reviews.toArray());
    const off = await saveNoteText(db, s, 'n', { front: 'la manzana', back: 'the apple', type: false }, at(2 * DAY));
    expect(off.status).toBe('saved');
    const stored = (await db.notes.get('n'))!;
    expect('answerMode' in stored).toBe(false);
    expect([stored.acceptBack, stored.acceptFront]).toEqual([['apple'], ['manzana']]);
    expect(off.status === 'saved' && off.note).toEqual(stored);
    await saveNoteText(db, s, 'n', { front: 'la manzana', back: 'the apple', type: true }, at(2 * DAY));
    expect((await db.notes.get('n'))!.answerMode).toBe('type');
    // No card and no review changed.
    expect(json(await db.cards.toArray())).toEqual(cardsBefore);
    expect(json(await db.reviews.toArray())).toEqual(reviewsBefore);
  });

  it('a changed list replaces the stored one; an empty one removes it; undefined leaves it as stored', async () => {
    const { s, db } = await typedNote();
    await saveNoteText(db, s, 'n', { front: 'la manzana', back: 'the apple', acceptBack: [' apple ', 'an apple', ''] }, at(2 * DAY));
    expect((await db.notes.get('n'))!.acceptBack).toEqual(['apple', 'an apple']);
    expect((await db.notes.get('n'))!.acceptFront).toEqual(['manzana']);
    await saveNoteText(db, s, 'n', { front: 'la manzana', back: 'the apple', acceptFront: [] }, at(2 * DAY));
    const n = (await db.notes.get('n'))!;
    expect('acceptFront' in n).toBe(false);
    expect([n.answerMode, n.acceptBack]).toEqual(['type', ['apple', 'an apple']]);
  });

  it('11 lines: nothing is written', async () => {
    const { s, db } = await typedNote();
    const before = json(await readAll(db));
    const err = await saveNoteText(db, s, 'n', { front: 'changed', back: 'the apple', acceptBack: eleven }, at(2 * DAY)).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AcceptListError);
    expect(json(await readAll(db))).toEqual(before);
  });

  it('an empty back with 11 lines: the empty back is what refuses (checked first, as before R-C3), nothing written', async () => {
    const { s, db } = await typedNote();
    const before = json(await readAll(db));
    const err = await saveNoteText(db, s, 'n', { front: 'changed', back: '  ', acceptBack: eleven }, at(2 * DAY)).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(EmptySideError);
    expect((err as EmptySideError).side).toBe('back');
    expect(json(await readAll(db))).toEqual(before);
  });
});

describe('W5 the repair’s lone reverse card swaps the lists', () => {
  it('a typed note whose forward card an old tab deleted: same question, same expected answer and entries; a second run writes nothing', async () => {
    const s = await scheduler();
    const db = await fresh();
    const deck = await putDeck(db);
    await addCard(db, s, { id: 'n', deckId: deck.id, front: 'la manzana', back: 'the apple', both: true, type: true, acceptBack: ['apple'], acceptFront: ['manzana'] }, at(-3 * DAY));
    const rev = (await db.cards.where('noteId').equals('n').toArray()).find((c) => c.slot === 'rev')!;
    await saveRating(db, s, snapshotOf(rev), Rating.Good, at(-2 * DAY));
    const noteBefore = (await db.notes.get('n'))!;
    const revBefore = (await db.cards.get(rev.id))!;
    const expectedBefore = expectedOf(noteBefore, 'rev');
    await db.cards.delete('n'); // the old tab's Delete card, on the forward card
    expect(needsRepair(await db.notes.toArray(), await db.cards.toArray())).toBe(true);
    await repairNotes(db);
    const note = (await db.notes.get('n'))!;
    const card = (await db.cards.get(rev.id))!;
    expect(card.slot).toBe('fwd');
    expect(note).toEqual({ ...noteBefore, kind: 'basic', front: 'the apple', back: 'la manzana', acceptBack: ['manzana'], acceptFront: ['apple'] });
    expect(expectedOf(note, 'fwd')).toEqual(expectedBefore);
    expect(compareTyped('manzana', expectedOf(note, 'fwd').answer, expectedOf(note, 'fwd').accept)).toEqual({ level: 'match', via: 'manzana' });
    for (const k of SCHED_KEYS) expect(card[k]).toEqual(revBefore[k]);
    expect(needsRepair(await db.notes.toArray(), await db.cards.toArray())).toBe(false);
    const after = json(await readAll(db));
    expect(await repairNotes(db)).toEqual({ changed: false, notesPut: 0, notesDeleted: 0, cardsPut: 0 });
    expect(json(await readAll(db))).toEqual(after);
  });

  it('with one list only, it moves to the other side and the first side has no key', async () => {
    const s = await scheduler();
    const db = await fresh();
    const deck = await putDeck(db);
    await addCard(db, s, { id: 'm', deckId: deck.id, front: 'Factor 2x + 2', back: '2(x+1)', both: true, type: true, acceptBack: ['2(x + 1)'] }, T0);
    await db.cards.delete('m');
    await repairNotes(db);
    const note = (await db.notes.get('m'))!;
    expect(note.acceptFront).toEqual(['2(x + 1)']);
    expect('acceptBack' in note).toBe(false);
    expect(expectedOf(note, 'fwd')).toEqual({ answer: 'Factor 2x + 2', accept: [] });
  });
});

describe('W6 export and restore', () => {
  async function filled() {
    const s = await scheduler();
    const db = await fresh();
    const deck = await putDeck(db);
    await saveCards(db, s, [
      { id: 'a', deckId: deck.id, front: 'yes', back: 'sí', type: true, acceptBack: ['si'] },
      { id: 'b', deckId: deck.id, front: 'la manzana', back: 'the apple', both: true, type: true, acceptFront: ['manzana'] },
      { id: 'c', deckId: deck.id, front: 'Thank you', back: 'Gracias', acceptBack: ['gracias'] },
      { id: 'd', deckId: deck.id, front: 'Spain', back: 'España' },
    ], T0);
    return db;
  }

  it('export writes the fields only when set; restore keeps them exactly', async () => {
    const db = await filled();
    const text = await exportBackupText(db, T0);
    const file = JSON.parse(text);
    expect(file.format).toBe(3);
    const byId = new Map<string, Record<string, unknown>>(file.notes.map((n: Record<string, unknown>) => [n.id, n]));
    expect([byId.get('a')!.answerMode, byId.get('a')!.acceptBack]).toEqual(['type', ['si']]);
    expect(byId.get('b')!.acceptFront).toEqual(['manzana']);
    expect('acceptBack' in byId.get('b')!).toBe(false);
    expect(['answerMode', 'acceptBack', 'acceptFront'].some((k) => k in byId.get('d')!)).toBe(false);
    expect([byId.get('c')!.answerMode, byId.get('c')!.acceptBack]).toEqual([undefined, ['gracias']]);
    const before = await readAll(db);
    const other = await fresh();
    expect((await restoreBackup(other, text)).ok).toBe(true);
    expect(await readAll(other)).toEqual(before);
  });

  it('refuses answerMode other than type, a list that isn’t text, and more than 10 entries; nothing is restored', async () => {
    const db = await filled();
    const good = JSON.parse(await exportBackupText(db, T0));
    const withNote = (patch: Record<string, unknown>) => JSON.stringify({ ...good, notes: good.notes.map((n: Note) => (n.id === 'a' ? { ...n, ...patch } : n)) });
    const bad: [string, Record<string, unknown>][] = [
      ['answerMode: x', { answerMode: 'x' }],
      ['answerMode: true', { answerMode: true }],
      ['a number entry', { acceptBack: ['si', 3] }],
      ['not a list', { acceptFront: 'manzana' }],
      ['11 entries', { acceptBack: eleven }],
    ];
    for (const [, patch] of bad) {
      const res = checkBackup(withNote(patch));
      expect(res.ok).toBe(false);
    }
    expect(checkBackup(withNote({ answerMode: 'x' }))).toMatchObject({ ok: false, message: "A card has a setting Nigiri doesn't know." });
    expect(checkBackup(withNote({ acceptBack: eleven }))).toMatchObject({ ok: false, message: 'A card has more than 10 other ways to write its answer.' });
    // Ten entries pass.
    expect(checkBackup(withNote({ acceptBack: eleven.slice(0, 10) })).ok).toBe(true);
    const target = await fresh();
    const res = await restoreBackup(target, withNote({ answerMode: 'x' }));
    expect(res.ok).toBe(false);
    expect(await target.notes.count()).toBe(0);
  });
});

describe('§0 R-C1 carry-overs', () => {
  async function bothNote() {
    const s = await scheduler();
    const db = await fresh();
    const deck = await putDeck(db);
    await addCard(db, s, { id: 'osm', deckId: deck.id, front: 'Osmosis', back: 'Water moving', both: true }, T0);
    await addCard(db, s, { id: 'mit', deckId: deck.id, front: 'Mitosis', back: 'Cell division' }, T0);
    const rev = (await db.cards.where('noteId').equals('osm').toArray()).find((c) => c.slot === 'rev')!;
    return { s, db, deck, rev };
  }

  it('§0.1 needsRepair flags a lone reverse card and a kind that doesn’t match its cards', async () => {
    const { db, rev } = await bothNote();
    const notes = await db.notes.toArray();
    const cards = await db.cards.toArray();
    expect(needsRepair(notes, cards)).toBe(false);
    // A lone reverse card (no forward card).
    expect(needsRepair(notes, cards.filter((c) => c.id !== 'osm'))).toBe(true);
    // A 'reverse' note without its reverse card.
    expect(needsRepair(notes, cards.filter((c) => c.id !== rev.id))).toBe(true);
    // A 'basic' note with a reverse card.
    expect(needsRepair(notes.map((n) => (n.id === 'osm' ? { ...n, kind: 'basic' as const } : n)), cards)).toBe(true);
    // Each is fixed by repairNotes, so the live snapshot shows the repaired row.
    await db.cards.delete('osm');
    const snap = await loadSnapshot(db, T0);
    expect(snap.cards.find((c) => c.id === rev.id)!.slot).toBe('fwd');
    expect(noteProblem(snap.notes, snap.cards)).toBeNull();
  });

  it('§0.2 loadSnapshot reads again when another caller repaired first (its own repair wrote nothing)', async () => {
    const { s, db, deck } = await bothNote();
    await db.cards.put({ ...newCardFields(s, 'old', T0), id: 'old', deckId: deck.id, front: 'Ribosome', back: 'Makes proteins', createdAt: T0 } as unknown as Card);
    const loading = loadSnapshot(db, T0);
    // Queued after loadSnapshot's first read and before its own repair (which starts on a fresh task).
    const theirs = repairNotes(db);
    const [snap, other] = await Promise.all([loading, theirs]);
    expect(other.changed).toBe(true);
    expect(snap.notesById.get('old')?.front).toBe('Ribosome');
    expect(snap.cards.find((c) => c.id === 'old')!.noteId).toBe('old');
  });

  it('§0.3 Export carries on when the repair throws: a clean database exports, a broken one says EXPORT_NEEDS_FIX', async () => {
    const { s, db, deck } = await bothNote();
    const real = db.transaction.bind(db) as (...args: unknown[]) => unknown;
    vi.spyOn(db, 'transaction').mockImplementation(((...args: unknown[]) => (args[0] === 'rw' ? Promise.reject(new Error('repair failed')) : real(...args))) as never);
    let file: string | null = null;
    await exportToFile(db, T0, (_n, text) => (file = text));
    expect(file).not.toBeNull();
    expect(checkBackup(file!).ok).toBe(true);
    // Broken (a card an old tab wrote without noteId) and the repair can't run: never downloaded.
    vi.restoreAllMocks();
    await db.cards.put({ ...newCardFields(s, 'old', T0), id: 'old', deckId: deck.id, front: 'Ribosome', back: 'Makes proteins', createdAt: T0 } as unknown as Card);
    vi.spyOn(db, 'transaction').mockImplementation(((...args: unknown[]) => (args[0] === 'rw' ? Promise.reject(new Error('repair failed')) : real(...args))) as never);
    let downloads = 0;
    const err = await exportToFile(db, T0, () => (downloads += 1)).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ExportCheckError);
    expect(downloads).toBe(0);
    expect(exportFailedLine(err)).toBe(EXPORT_NEEDS_FIX);
  });

  it('§0.5 the export line', () => {
    expect(EXPORT_NEEDS_FIX).toBe('Not exported. Nigiri needs to repair some cards first: close any other Nigiri windows, reload this one, then tap Export backup again.');
  });

  it('§0.6 (retired by R-C3, D153 and §11.8): on test day every unseen card is due, so the rest line is gone', async () => {
    const copy = (await import('../src/lib/testCopy')) as Record<string, unknown>;
    expect(copy.REST_LINE).toBeUndefined();
    expect(copy.restLine).toBeUndefined();
  });
});
