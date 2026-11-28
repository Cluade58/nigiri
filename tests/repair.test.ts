// R-C1 pass 2 (D143(1); QA-19F F1, CR-19G F3): the self-repair. A window still on a build from before R-C1
// (an "old tab") writes version 1 shapes into the version 2 database; repairNotes puts them right in steps
// (a)–(e), writes nothing when the data is clean, and never writes a review, a scheduling field or a mark.
// Vitest, fake-indexeddb, the real pinned ts-fsrs; T0 = 2026-11-09T15:00Z.
import { afterEach, describe, expect, it } from 'vitest';
import { liveQuery } from 'dexie';
import { Rating } from 'ts-fsrs';
import { checkBackup, readAll } from '../src/lib/backup';
import { createDb, type Card, type CardV1, type NigiriDb, type Note } from '../src/lib/db';
import { EXPORT_NEEDS_FIX, ExportCheckError, exportFailedLine, exportToFile } from '../src/lib/exportFile';
import { faceOfCard, noteProblem } from '../src/lib/notes';
import { needsRepair, planRepair, repairNotes, type StoredCard } from '../src/lib/repair';
import { addCard, saveCards, saveRating, snapshotOf } from '../src/lib/saves';
import { SCHED_KEYS, newCardFields } from '../src/lib/scheduler';
import { loadSnapshot, type Snapshot } from '../src/lib/snapshot';
import { xpOf } from '../src/lib/xp';
import { DAY, MIN, T0, at, putDeck, scheduler } from './helpers';

const open: NigiriDb[] = [];
afterEach(() => {
  while (open.length) open.pop()!.close();
});
let n = 0;
async function fresh(): Promise<NigiriDb> {
  const db = createDb(`nigiri-repair-${Date.now()}-${n++}`);
  await db.open();
  open.push(db);
  return db;
}

/**
 * Biology with three written cards: "Osmosis" with Both directions (forward card reviewed once, reverse card
 * reviewed once a day later), "Mitosis" (basic, reviewed) and "Cristae" (basic, new, pasted).
 */
async function setup() {
  const s = await scheduler();
  const db = await fresh();
  const deck = await putDeck(db);
  await saveCards(db, s, [{ id: 'osm', deckId: deck.id, front: 'Osmosis', back: 'Water moving', both: true }, { id: 'mit', deckId: deck.id, front: 'Mitosis', back: 'Cell division' }], at(-10 * DAY));
  await saveCards(db, s, [{ id: 'cri', deckId: deck.id, front: 'Cristae', back: 'Folds' }], at(-9 * DAY), { origin: 'paste' });
  const cards = await db.cards.toArray();
  const osmFwd = cards.find((c) => c.noteId === 'osm' && c.slot === 'fwd')!;
  const osmRev = cards.find((c) => c.noteId === 'osm' && c.slot === 'rev')!;
  const mit = cards.find((c) => c.noteId === 'mit')!;
  await saveRating(db, s, snapshotOf(osmFwd), Rating.Good, at(-8 * DAY));
  await saveRating(db, s, snapshotOf(osmRev), Rating.Good, at(-7 * DAY));
  await saveRating(db, s, snapshotOf(mit), Rating.Good, at(-8 * DAY));
  return { s, db, deck, revId: osmRev.id };
}

/** Everything as stored, for "nothing changed" and "only these changed". */
async function dump(db: NigiriDb) {
  const all = await readAll(db);
  return JSON.parse(JSON.stringify(all)) as typeof all;
}

/** Writes a card the way an old tab's code would: put, any shape. */
const rawPut = (db: NigiriDb, card: object) => db.cards.put(card as Card);

/** The scheduling fields and marks of a card, for "untouched". */
const schedAndMarks = (c: Card | StoredCard) => ({
  ...Object.fromEntries(SCHED_KEYS.map((k) => [k, c[k]])),
  suspendedAt: c.suspendedAt,
  flaggedAt: c.flaggedAt,
  suspendedSpans: c.suspendedSpans,
  id: c.id,
  createdAt: c.createdAt,
  deckId: c.deckId,
});

describe('repairNotes on clean data', () => {
  it('writes nothing, reports no change, and the cheap check passes', async () => {
    const { db } = await setup();
    const before = await dump(db);
    expect(needsRepair(await db.notes.toArray(), await db.cards.toArray())).toBe(false);
    expect(planRepair(await db.decks.toArray(), await db.notes.toArray(), await db.cards.toArray())).toEqual({ putNotes: [], deleteNotes: [], putCards: [] });
    const res = await repairNotes(db);
    expect(res).toEqual({ changed: false, notesPut: 0, notesDeleted: 0, cardsPut: 0 });
    expect(await dump(db)).toEqual(before);
  });
});

describe('(a) a card without noteId: the old tab’s Add card, or its Restore', () => {
  it('becomes a Basic note with the card’s id and exact text, and its card gains noteId and slot fwd', async () => {
    const { s, db, deck } = await setup();
    const v1: CardV1 = { ...newCardFields(s, 'old-1', at(-MIN)), id: 'old-1', deckId: deck.id, front: '  Ribosome ', back: 'Makes proteins', createdAt: at(-MIN), suspendedAt: null, flaggedAt: null, suspendedSpans: [] };
    await rawPut(db, v1);
    expect(needsRepair(await db.notes.toArray(), await db.cards.toArray())).toBe(true);
    const reviewsBefore = await db.reviews.toArray();
    const res = await repairNotes(db);
    expect(res).toEqual({ changed: true, notesPut: 1, notesDeleted: 0, cardsPut: 1 });
    expect(await db.notes.get('old-1')).toEqual({ id: 'old-1', deckId: deck.id, kind: 'basic', front: '  Ribosome ', back: 'Makes proteins', createdAt: at(-MIN) });
    const card = (await db.cards.get('old-1'))!;
    expect([card.noteId, card.slot, 'front' in card, 'back' in card]).toEqual(['old-1', 'fwd', false, false]);
    expect(schedAndMarks(card)).toEqual(schedAndMarks(v1));
    expect(await db.reviews.toArray()).toEqual(reviewsBefore);
    expect(noteProblem(await db.notes.toArray(), await db.cards.toArray())).toBeNull();
  });

  it('overwrites a note with the same id (the card’s text is newer), and keeps it Both directions while its reverse card is there', async () => {
    const { db } = await setup();
    // The old tab put the forward card of "Osmosis" back as a version 1 card with new text.
    const fwd = (await db.cards.get('osm'))!;
    const { noteId: _n, slot: _s, ...rest } = fwd;
    void _n;
    void _s;
    await rawPut(db, { ...rest, front: 'Osmosis (biology)', back: 'Water moving across a membrane' });
    await repairNotes(db);
    const note = (await db.notes.get('osm'))!;
    expect([note.front, note.back, note.kind]).toEqual(['Osmosis (biology)', 'Water moving across a membrane', 'reverse']);
    expect(noteProblem(await db.notes.toArray(), await db.cards.toArray())).toBeNull();
    expect(schedAndMarks((await db.cards.get('osm'))!)).toEqual(schedAndMarks(fwd));
  });
});

describe('(b) a card with noteId that carries its own text: the old tab’s text edit', () => {
  it('a forward card: the text moves to its note and the card loses it; the schedule stays', async () => {
    const { db } = await setup();
    const before = (await db.cards.get('mit'))!;
    await db.cards.update('mit', { front: 'Mitosis?', back: 'Division into two identical cells' } as Partial<Card>);
    await repairNotes(db);
    const note = (await db.notes.get('mit'))!;
    expect([note.front, note.back]).toEqual(['Mitosis?', 'Division into two identical cells']);
    expect(await db.cards.get('mit')).toEqual(before);
  });

  it('a reverse card: its front is the note’s back (the old tab showed the back as its question)', async () => {
    const { db, revId } = await setup();
    const before = (await db.cards.get(revId))!;
    await db.cards.update(revId, { front: 'Water moving across a membrane', back: 'Osmosis!' } as Partial<Card>);
    await repairNotes(db);
    const note = (await db.notes.get('osm'))!;
    expect([note.front, note.back, note.kind]).toEqual(['Osmosis!', 'Water moving across a membrane', 'reverse']);
    // The forward card still asks the front: front → back.
    const notesById = new Map([[note.id, note]]);
    expect(faceOfCard(notesById, { noteId: 'osm', slot: 'fwd' })).toEqual({ prompt: 'Osmosis!', answer: 'Water moving across a membrane' });
    expect(await db.cards.get(revId)).toEqual(before);
  });

  it('an origin on a card goes, and the note keeps its own (D137: it never changes)', async () => {
    const { db } = await setup();
    await db.cards.update('cri', { origin: 'paste', front: 'Cristae', back: 'Folds' } as Partial<Card>);
    await db.cards.update('mit', { origin: 'paste' } as Partial<Card>);
    await repairNotes(db);
    expect('origin' in (await db.notes.get('mit'))!).toBe(false);
    expect((await db.notes.get('cri'))!.origin).toBe('paste');
    for (const c of await db.cards.toArray()) expect('origin' in c).toBe(false);
  });
});

describe('(c) notes with no cards, or whose deck is gone', () => {
  it('the old tab’s Delete card leaves the note: it goes; the old tab’s Delete deck leaves notes: they go', async () => {
    const { s, db } = await setup();
    // Delete card, as version 1 did it: the card and its reviews, not the note.
    await db.transaction('rw', db.cards, db.reviews, async () => {
      await db.reviews.where('cardId').equals('mit').delete();
      await db.cards.delete('mit');
    });
    // Delete deck, as version 1 did it, on another deck: cards, reviews, test and deck; the notes stay.
    const chem = await putDeck(db, 'Chemistry', 'yellow');
    await saveCards(db, s, [{ id: 'mol', deckId: chem.id, front: 'Mole', back: '6.02e23' }], T0);
    await db.transaction('rw', db.decks, db.cards, async () => {
      await db.cards.where('deckId').equals(chem.id).delete();
      await db.decks.delete(chem.id);
    });
    expect(needsRepair(await db.notes.toArray(), await db.cards.toArray())).toBe(true);
    const res = await repairNotes(db);
    expect(res.notesDeleted).toBe(2);
    expect(await db.notes.get('mit')).toBeUndefined();
    expect(await db.notes.get('mol')).toBeUndefined();
    expect(noteProblem(await db.notes.toArray(), await db.cards.toArray())).toBeNull();
  });
});

describe('(d) a Both directions note without its reverse card', () => {
  it('becomes basic; the forward card is untouched', async () => {
    const { db, revId } = await setup();
    const fwd = (await db.cards.get('osm'))!;
    await db.transaction('rw', db.cards, db.reviews, async () => {
      await db.reviews.where('cardId').equals(revId).delete();
      await db.cards.delete(revId);
    });
    await repairNotes(db);
    expect((await db.notes.get('osm'))!.kind).toBe('basic');
    expect(await db.cards.get('osm')).toEqual(fwd);
    expect(noteProblem(await db.notes.toArray(), await db.cards.toArray())).toBeNull();
  });
});

describe('(e) a lone reverse card (its forward card deleted)', () => {
  it('becomes the forward card and the note’s sides swap: the same question, the same memory, the same reviews', async () => {
    const { db, revId } = await setup();
    const snapBefore = await loadSnapshot(db, T0);
    const revBefore = (await db.cards.get(revId))!;
    const faceBefore = faceOfCard(snapBefore.notesById, revBefore);
    await db.transaction('rw', db.cards, db.reviews, async () => {
      await db.reviews.where('cardId').equals('osm').delete();
      await db.cards.delete('osm');
    });
    const reviewsBefore = await db.reviews.toArray();
    const xpBefore = xpOf(await db.cards.toArray(), reviewsBefore, await db.notes.toArray());
    await repairNotes(db);
    const card = (await db.cards.get(revId))!;
    const note = (await db.notes.get('osm'))!;
    expect(card.slot).toBe('fwd');
    expect([note.kind, note.front, note.back, note.createdAt]).toEqual(['basic', 'Water moving', 'Osmosis', snapBefore.notesById.get('osm')!.createdAt]);
    // faceOf(note, 'fwd') now equals the old faceOf(note, 'rev').
    expect(faceOfCard(new Map([[note.id, note]]), card)).toEqual(faceBefore);
    expect(faceBefore).toEqual({ prompt: 'Water moving', answer: 'Osmosis' });
    // Every scheduling field, mark, id and createdAt as it was; the reviews identical; XP unchanged.
    expect(schedAndMarks(card)).toEqual(schedAndMarks(revBefore));
    for (const k of SCHED_KEYS) expect(card[k]).toEqual(revBefore[k]);
    expect(await db.reviews.toArray()).toEqual(reviewsBefore);
    expect(xpOf(await db.cards.toArray(), await db.reviews.toArray(), await db.notes.toArray())).toEqual(xpBefore);
    expect(noteProblem(await db.notes.toArray(), await db.cards.toArray())).toBeNull();
  });
});

describe('a mixed case, then idempotency', () => {
  it('(a)–(e) at once: every invariant holds, the reviews are untouched, and a second run writes nothing', async () => {
    const { s, db, deck, revId } = await setup();
    const reviews = await db.reviews.toArray();
    // A second Both directions note whose forward card the old tab deletes.
    await saveCards(db, s, [{ id: 'atp', deckId: deck.id, front: 'ATP', back: 'Energy', both: true }], at(-MIN));
    const atpRev = (await db.cards.where('noteId').equals('atp').toArray()).find((c) => c.slot === 'rev')!;
    await db.cards.delete('atp');
    // (a) a new version 1 card; (b) a text edit on the reverse card of Osmosis; (c) Mitosis deleted; (d) Cristae's note marked reverse.
    await rawPut(db, { ...newCardFields(s, 'old-2', T0), id: 'old-2', deckId: deck.id, front: 'Ribosome', back: 'Makes proteins', createdAt: T0 });
    await db.cards.update(revId, { front: 'Water moving (edited)', back: 'Osmosis' } as Partial<Card>);
    await db.transaction('rw', db.cards, db.reviews, async () => {
      await db.reviews.where('cardId').equals('mit').delete();
      await db.cards.delete('mit');
    });
    await db.notes.update('cri', { kind: 'reverse' });
    const res = await repairNotes(db);
    expect(res.changed).toBe(true);
    const notes = await db.notes.toArray();
    const cards = await db.cards.toArray();
    expect(noteProblem(notes, cards)).toBeNull();
    expect(needsRepair(notes, cards)).toBe(false);
    expect(notes.map((x) => x.id).sort()).toEqual(['atp', 'cri', 'old-2', 'osm']);
    expect((await db.notes.get('osm'))!.back).toBe('Water moving (edited)');
    expect((await db.notes.get('cri'))!.kind).toBe('basic');
    expect([(await db.notes.get('atp'))!.front, (await db.cards.get(atpRev.id))!.slot]).toEqual(['Energy', 'fwd']);
    expect(await db.reviews.toArray()).toEqual(reviews.filter((r) => r.cardId !== 'mit'));
    // The file Export would make passes Restore's own check.
    const text = JSON.stringify({ ...(await readAll(db)), app: 'nigiri', format: 2, exportedAt: T0, scheduler: { package: 'ts-fsrs', version: '6.0.0', model: 'FSRS-7' } });
    expect(checkBackup(text).ok).toBe(true);
    // Idempotent: the second run writes nothing.
    const after = await dump(db);
    expect(await repairNotes(db)).toEqual({ changed: false, notesPut: 0, notesDeleted: 0, cardsPut: 0 });
    expect(await dump(db)).toEqual(after);
  });
});

describe('where it runs', () => {
  it('loadSnapshot repairs and reads once more, also inside a live query (no rw-in-liveQuery error)', async () => {
    const { s, db, deck } = await setup();
    await rawPut(db, { ...newCardFields(s, 'old-3', T0), id: 'old-3', deckId: deck.id, front: 'Ribosome', back: 'Makes proteins', createdAt: T0 });
    const snaps: Snapshot[] = [];
    const errors: unknown[] = [];
    await new Promise<void>((resolve) => {
      const sub = liveQuery(() => loadSnapshot(db, T0)).subscribe({
        next: (snap) => {
          snaps.push(snap);
          if (snap.notesById.has('old-3')) {
            sub.unsubscribe();
            resolve();
          }
        },
        error: (e) => {
          errors.push(e);
          sub.unsubscribe();
          resolve();
        },
      });
    });
    expect(errors).toEqual([]);
    const last = snaps[snaps.length - 1];
    expect(last.notesById.get('old-3')!.front).toBe('Ribosome');
    expect(last.cards.find((c) => c.id === 'old-3')!.noteId).toBe('old-3');
    expect(needsRepair(await db.notes.toArray(), await db.cards.toArray())).toBe(false);
  });

  it('Export repairs first, and the file passes the check; a file that would still be refused is never downloaded', async () => {
    const { s, db, deck } = await setup();
    await rawPut(db, { ...newCardFields(s, 'old-4', T0), id: 'old-4', deckId: deck.id, front: 'Ribosome', back: 'Makes proteins', createdAt: T0 });
    let file: string | null = null;
    await exportToFile(db, T0, (_name, text) => (file = text));
    expect(file).not.toBeNull();
    expect(checkBackup(file!).ok).toBe(true);
    expect(JSON.parse(file!).notes.some((x: Note) => x.id === 'old-4')).toBe(true);
    // A card whose note is gone and that has no words left (nothing the repair can rebuild): refused.
    await rawPut(db, { ...(await db.cards.get('mit'))!, id: 'orphan', cardId: 'orphan', noteId: 'nowhere' });
    let downloads = 0;
    const err = await exportToFile(db, T0, () => (downloads += 1)).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ExportCheckError);
    expect(downloads).toBe(0);
    expect(exportFailedLine(err)).toBe(EXPORT_NEEDS_FIX);
    expect(exportFailedLine(new Error('disk'))).toBe('Not exported. Tap Export backup again.');
  });

  it('addCard’s cards and Both directions never look like they need a repair', async () => {
    const s = await scheduler();
    const db = await fresh();
    const deck = await putDeck(db);
    await addCard(db, s, { id: 'x', deckId: deck.id, front: 'A', back: 'B', both: true }, T0);
    expect(needsRepair(await db.notes.toArray(), await db.cards.toArray())).toBe(false);
  });
});
