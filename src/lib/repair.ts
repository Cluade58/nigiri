// R-C1 pass 2 (D143(1); QA-19F F1, CR-19G F3): self-repair. A window still running a build from before
// R-C1 (an "old tab") keeps writing version 1 shapes into the version 2 database: Dexie reopens a newer
// database without a version, so its Add card, text edit, Delete card and Restore still work there. What
// they leave behind, and what this puts right, in this order:
// (a) a card without noteId (Add card, or Restore writing version 1 cards): fromV1, the same as the upgrade.
//     A note with the card's id is overwritten (the card's text is newer; (d) makes it 'reverse' again
//     while its reverse card is there).
// (b) a card with noteId that also carries front/back/origin (a text edit): the text moves into its note
//     (on a reverse card the old tab showed the back as the front, so its front is the note's back), then
//     the card loses those fields. A note's origin never changes (D137).
// (c) notes with no cards (Delete card, Restore), or whose deck is gone (Delete deck): deleted.
// (d) a 'reverse' note without its reverse card (the reverse card deleted): 'basic'; a 'basic' note with
//     both its cards: 'reverse'.
// (e) a lone reverse card (its forward card deleted): it becomes the forward card and the note's front and
//     back swap, so it asks the same question and keeps the same memory.
// It never writes a review, a scheduling field (a card is put back with every value exactly as read) or a
// mark, and keeps every card's id and createdAt and every note's id and createdAt (writing XP stays as it
// was). Clean data writes nothing, so a second run writes nothing. planRepair is pure; repairNotes reads and
// writes in one rw transaction.
// R-C3 (D152; mockups/r-c3-plan.md §8): a Cloze note is clean when its cards' slots are exactly its blanks. (f) A
// blank left with no card (only a build from before R-C1, deleting one card, could do it) loses its markup and keeps
// its words. In (b) a Cloze card carrying version 1 text fields just loses them: the note's text wins. (d) and (e)
// skip Cloze notes. A mismatch no build can produce (a card for a blank the front doesn't have, a front that doesn't
// parse) is left alone: noteProblem refuses it, and needsRepair doesn't flag it, so nothing re-reads in a loop.
import { blanksOf, isClozeSlot, slotOf, type Blank } from './cloze';
import type { Card, CardSlot, CardV1, Deck, NigiriDb, Note } from './db';
import { fromV1 } from './notes';

/** The fields a version 1 card carried and a version 2 card never has. */
const V1_FIELDS = ['front', 'back', 'origin'] as const;

/** A card as it may be stored after an old tab wrote it: maybe no noteId or slot, maybe its own text. */
export type StoredCard = Omit<Card, 'noteId' | 'slot'> & { noteId?: string; slot?: CardSlot } & Partial<Pick<CardV1, 'front' | 'back' | 'origin'>>;

const hasNote = (c: { noteId?: unknown }): c is { noteId: string } => typeof c.noteId === 'string' && c.noteId !== '';
const hasV1Fields = (c: object): boolean => V1_FIELDS.some((k) => k in c);

/**
 * loadSnapshot's cheap check, in memory, one pass over each list: a card without noteId, a card with its own
 * text, a note with no cards, a note with no forward card but a reverse card (a lone reverse card), or a note whose
 * kind doesn't match its cards (a 'reverse' note without its reverse card, a 'basic' note with one), or (R-C3) a
 * Cloze note with a blank that has no card while every card has its blank. Each is something repairNotes always fixes
 * ((a)–(f)), so the re-read after a repair passes it (R-C2 §0.1, CR-19H, QA-19G). A clean Cloze note (its slots are
 * its blanks) and a mismatch repair leaves alone are both false.
 */
export function needsRepair(notes: readonly Pick<Note, 'id' | 'kind' | 'front'>[], cards: readonly object[]): boolean {
  const slots = new Map<string, Set<string>>();
  for (const c of cards as readonly StoredCard[]) {
    if (!hasNote(c) || hasV1Fields(c)) return true;
    let s = slots.get(c.noteId);
    if (!s) {
      s = new Set();
      slots.set(c.noteId, s);
    }
    if (c.slot) s.add(c.slot);
  }
  return notes.some((n) => {
    const s = slots.get(n.id);
    if (!s || s.size === 0) return true;
    if (n.kind === 'cloze') return unwrapPlan(n.front, s) !== null;
    if (!s.has('fwd')) return s.has('rev');
    return n.kind === 'reverse' ? !s.has('rev') : s.has('rev');
  });
}

/**
 * (f)'s blanks to unwrap for a Cloze note with these card slots: those with no card, when every card's slot is a
 * blank of the front (which parses). Null when there's nothing to do, or the note is a mismatch repair leaves alone.
 */
function unwrapPlan(front: string, slots: ReadonlySet<string>): Blank[] | null {
  const parse = blanksOf(front);
  if (parse.problem || parse.blanks.length === 0) return null;
  const blanks = new Set<string>(parse.blanks.map((b) => slotOf(b.n)));
  if ([...slots].some((s) => !blanks.has(s))) return null;
  const lone = parse.blanks.filter((b) => !slots.has(slotOf(b.n)));
  return lone.length > 0 ? lone : null;
}

/** The front with these blanks' markup removed and their words kept. */
function unwrap(front: string, blanks: readonly Blank[]): string {
  let out = front;
  for (const b of [...blanks].sort((x, y) => y.start - x.start)) out = out.slice(0, b.start) + b.words + out.slice(b.end);
  return out;
}

export interface RepairPlan {
  /** Notes to write (new, or changed text, kind or both). */
  putNotes: Note[];
  /** Note ids to delete. */
  deleteNotes: string[];
  /** Cards to write: each the stored record without front/back/origin, with noteId and slot. */
  putCards: Card[];
}

function withoutV1Fields(c: StoredCard): StoredCard {
  const rest = { ...c };
  for (const k of V1_FIELDS) delete rest[k];
  return rest;
}

/**
 * (e)'s note: front and back swap, and so do the Also accept lists (R-C2, D144). A list that isn't there stays
 * missing on its new side (no key with an empty value), so a second run compares equal.
 */
function swapSides(note: Note, kind: Note['kind']): Note {
  const { acceptBack, acceptFront, ...rest } = note;
  return {
    ...rest,
    front: note.back,
    back: note.front,
    kind,
    ...(acceptBack !== undefined ? { acceptFront: acceptBack } : {}),
    ...(acceptFront !== undefined ? { acceptBack: acceptFront } : {}),
  };
}

const byCreated = (a: Pick<Card, 'createdAt' | 'id'>, b: Pick<Card, 'createdAt' | 'id'>) =>
  a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** What repairNotes writes for these records, in steps (a)–(e). Pure; an empty plan means clean. */
export function planRepair(decks: readonly Pick<Deck, 'id'>[], storedNotes: readonly Note[], storedCards: readonly StoredCard[]): RepairPlan {
  const deckIds = new Set(decks.map((d) => d.id));
  const notes = new Map(storedNotes.map((n) => [n.id, n]));
  const cards = new Map(storedCards.map((c) => [c.id, c]));
  const dirtyNotes = new Set<string>();
  const dirtyCards = new Set<string>();
  const deleted = new Set<string>();
  const setNote = (n: Note) => {
    notes.set(n.id, n);
    dirtyNotes.add(n.id);
  };
  const setCard = (c: StoredCard) => {
    cards.set(c.id, c);
    dirtyCards.add(c.id);
  };

  // (a) A card without noteId: the version 2 upgrade, card by card.
  for (const c of storedCards) {
    if (hasNote(c)) continue;
    const moved = fromV1(c as CardV1);
    setNote(moved.note);
    setCard(moved.card);
  }

  // (b) A card with noteId that carries its own text: the text goes to its note. R-C3: a Cloze card (or a card of a
  // Cloze note) just loses the fields; the note's text wins.
  for (const c of [...cards.values()]) {
    if (!hasNote(c) || !hasV1Fields(c)) continue;
    if ((c.slot && isClozeSlot(c.slot)) || notes.get(c.noteId)?.kind === 'cloze') {
      setCard(withoutV1Fields(c));
      continue;
    }
    const rev = c.slot === 'rev';
    // What the old tab showed as this card's front is its question: the note's back on a reverse card.
    const asked = typeof c.front === 'string' ? c.front : undefined;
    const answer = typeof c.back === 'string' ? c.back : undefined;
    const front = rev ? answer : asked;
    const back = rev ? asked : answer;
    const note = notes.get(c.noteId);
    if (note) {
      const next = { ...note, front: front ?? note.front, back: back ?? note.back };
      if (next.front !== note.front || next.back !== note.back) setNote(next);
    } else if (front !== undefined && back !== undefined) {
      // Its note is gone but the card still has its words: they make its note again.
      setNote({ id: c.noteId, deckId: c.deckId, kind: rev ? 'reverse' : 'basic', front, back, createdAt: c.createdAt });
    }
    setCard(withoutV1Fields(c));
  }

  // Each note's cards, now, grouped once (R-C2 §0.4, CR-19H opt 3). From here on no card changes its note:
  // (e) changes a card's slot only, after its own note's last read of the group.
  const byNote = new Map<string, StoredCard[]>();
  for (const c of cards.values()) {
    if (!hasNote(c)) continue;
    const list = byNote.get(c.noteId);
    if (list) list.push(c);
    else byNote.set(c.noteId, [c]);
  }
  for (const list of byNote.values()) list.sort(byCreated);
  const cardsOf = (noteId: string): StoredCard[] => byNote.get(noteId) ?? [];
  const storedIds = new Set(storedNotes.map((n) => n.id));

  // (c) Notes with no cards, or whose deck is gone.
  for (const note of [...notes.values()]) {
    if (cardsOf(note.id).length > 0 && deckIds.has(note.deckId)) continue;
    notes.delete(note.id);
    dirtyNotes.delete(note.id);
    if (storedIds.has(note.id)) deleted.add(note.id);
  }

  for (const note of [...notes.values()]) {
    const mine = cardsOf(note.id);
    // R-C3 (f): a Cloze note's blank with no card loses its markup; (d) and (e) never touch a Cloze note.
    if (note.kind === 'cloze') {
      const lone = unwrapPlan(note.front, new Set(mine.map((c) => c.slot ?? '')));
      if (lone) setNote({ ...note, front: unwrap(note.front, lone) });
      continue;
    }
    const revs = mine.filter((c) => c.slot === 'rev');
    // (d) A 'reverse' note whose reverse card is gone. (And the other way round, which no old tab can cause
    // but Restore would refuse: a 'basic' note with both its cards becomes 'reverse'.)
    if (note.kind === 'reverse' && revs.length === 0) {
      setNote({ ...note, kind: 'basic' });
      continue;
    }
    if (note.kind === 'basic' && revs.length > 0 && mine.some((c) => c.slot === 'fwd')) {
      setNote({ ...note, kind: 'reverse' });
      continue;
    }
    // (e) A lone reverse card: it becomes the forward card, and the note's sides swap, so the question it
    // asks (faceOf) and its memory stay the same. R-C2 (D144): the Also accept lists swap with the sides, so
    // a typed card still expects the same answer (expectedOf).
    if (revs.length > 0 && !mine.some((c) => c.slot === 'fwd')) {
      const [first, ...others] = revs;
      setCard({ ...first, slot: 'fwd' });
      setNote(swapSides(note, others.length > 0 ? 'reverse' : 'basic'));
    }
  }

  return {
    putNotes: [...dirtyNotes].map((id) => notes.get(id)!),
    deleteNotes: [...deleted],
    putCards: [...dirtyCards].map((id) => cards.get(id) as Card),
  };
}

export interface RepairResult {
  /** True when anything was written. */
  changed: boolean;
  notesPut: number;
  notesDeleted: number;
  cardsPut: number;
}

/**
 * Self-repair (D143(1)): one rw transaction over decks (read only), notes and cards. Everything is read
 * inside it and planRepair decides; clean data writes nothing. Reviews are never in it.
 */
export async function repairNotes(db: NigiriDb): Promise<RepairResult> {
  return db.transaction('rw', [db.decks, db.notes, db.cards], async () => {
    const [decks, notes, cards] = await Promise.all([db.decks.toArray(), db.notes.toArray(), db.cards.toArray()]);
    const plan = planRepair(decks, notes, cards as StoredCard[]);
    if (plan.deleteNotes.length > 0) await db.notes.bulkDelete(plan.deleteNotes);
    if (plan.putNotes.length > 0) await db.notes.bulkPut(plan.putNotes);
    if (plan.putCards.length > 0) await db.cards.bulkPut(plan.putCards);
    const changed = plan.deleteNotes.length + plan.putNotes.length + plan.putCards.length > 0;
    return { changed, notesPut: plan.putNotes.length, notesDeleted: plan.deleteNotes.length, cardsPut: plan.putCards.length };
  });
}

/**
 * repairNotes, started outside the caller's Dexie zone. A live query's reads run in a zone that refuses rw
 * transactions (Dexie's "Readwrite transaction in liveQuery context"), so loadSnapshot starts the repair
 * from a fresh task, which runs in Dexie's global zone.
 */
export function repairOutsideZone(db: NigiriDb): Promise<RepairResult> {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      repairNotes(db).then(resolve, reject);
    }, 0);
  });
}
