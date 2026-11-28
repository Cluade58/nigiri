// R-C1 (D140): notes and the cards they make. Pure: nothing here reads storage or the clock.
// A note holds the text once; each card shows it through faceOf(note, slot), so an edit can never leave
// two directions disagreeing. On screen it's always "card": the word "note" never appears.
// R-C3 (D152): a Cloze note's cards are its blanks, one per number, in number order; each shows its own blank as
// the gap and the others as their words (clozeFace), with the note's back as Extra under the answer.
import { blankNumbers, blanksOf, clozeFace, isClozeSlot, numberOf, slotOf } from './cloze';
import type { Card, CardSlot, CardV1, Note, NoteKind } from './db';

/**
 * The cards a note has, in order: 'basic' → the forward card; 'reverse' → forward, then the reverse card; 'cloze'
 * (R-C3) → one per blank, in number order ('c1', 'c3', …), read from its front (none if the front doesn't parse).
 */
export function slotsOf(note: Pick<Note, 'kind'> & { front?: string }): CardSlot[] {
  if (note.kind === 'cloze') return blankNumbers(note.front ?? '').map(slotOf);
  return note.kind === 'reverse' ? ['fwd', 'rev'] : ['fwd'];
}

/**
 * What a card shows: its question (`prompt`) and its answer. R-C3: a Cloze card's face is `cloze`: its prompt holds
 * the asked blank as GAP (marks.tsx draws it as the gap), and `extra` (its note's back, if any) shows under the answer.
 */
export interface Face {
  prompt: string;
  answer: string;
  extra?: string;
  cloze?: true;
}

/**
 * The one way text reaches the screen: the forward card asks the front; the reverse card asks the back; a Cloze
 * card ('c<n>') asks its blank in the front, the other blanks showing their words (Anki's convention, D153(3)).
 */
export function faceOf(note: Pick<Note, 'front' | 'back'>, slot: CardSlot): Face {
  if (isClozeSlot(slot)) return { ...clozeFace(note.front, numberOf(slot)!, note.back), cloze: true };
  return slot === 'rev' ? { prompt: note.back, answer: note.front } : { prompt: note.front, answer: note.back };
}

/** A card's face, through its note. A card whose note can't be found (it can't exist) shows nothing. */
export function faceOfCard(notesById: ReadonlyMap<string, Note>, card: Pick<Card, 'noteId' | 'slot'>): Face {
  const note = notesById.get(card.noteId);
  return note ? faceOf(note, card.slot) : { prompt: '', answer: '' };
}

/** 'reverse' when Both directions is on. R-C3: 'cloze' when the draft is Cloze (a front with a blank), whatever the box. */
export const kindOf = (both: boolean | undefined, cloze?: boolean): NoteKind => (cloze ? 'cloze' : both ? 'reverse' : 'basic');

/**
 * The version 2 migration of one version 1 card, and Restore's reading of a format 1 file: a Basic note with
 * the card's own id, deck, createdAt, origin and its text exactly as stored (no trim, no normalising), and the
 * card itself unchanged except that it loses front, back and origin and gains noteId = its id and slot 'fwd'.
 * Every scheduling field and every mark is carried over as it was.
 */
export function fromV1(v1: CardV1): { note: Note; card: Card } {
  const { front, back, origin, ...rest } = v1;
  const note: Note = {
    id: v1.id,
    deckId: v1.deckId,
    kind: 'basic',
    front,
    back,
    createdAt: v1.createdAt,
    ...(origin !== undefined ? { origin } : {}),
  };
  return { note, card: { ...rest, noteId: v1.id, slot: 'fwd' } };
}

/** One written card on the deck page or Add card: its note and its cards (forward first). */
export interface NoteRow {
  note: Note;
  cards: Card[];
}

/** Forward first, then the reverse card; Cloze cards by their blank's number (R-C3). */
const slotRank = (slot: string): number => (slot === 'fwd' ? 0 : slot === 'rev' ? 1 : 1 + (numberOf(slot) ?? 1000));
const slotOrder = (a: Pick<Card, 'slot'>, b: Pick<Card, 'slot'>) => slotRank(a.slot) - slotRank(b.slot);

/** The deck page's order of written cards: newest first (a note's createdAt is its forward card's), ties by id. */
export const newestFirst = (a: Pick<Note, 'createdAt' | 'id'>, b: Pick<Note, 'createdAt' | 'id'>): number =>
  b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : -1);

/**
 * R-D2 (r-d2-plan.md §C4): single cards in the deck page's order: notes newest first, then each note's cards
 * (forward, then its reverse card; blanks in number order). A card whose note isn't in `notes` comes last.
 */
export function inDeckOrder(notes: readonly Note[], cards: readonly Card[]): Card[] {
  const out = noteRows([...notes].sort(newestFirst), cards).flatMap((r) => r.cards);
  if (out.length === cards.length) return out;
  const seen = new Set(out.map((c) => c.id));
  for (const c of cards) if (!seen.has(c.id)) out.push(c);
  return out;
}

/** Each note with its cards, forward first, in the notes' order. A note with no card here is left out. */
export function noteRows(notes: readonly Note[], cards: readonly Card[]): NoteRow[] {
  const byNote = new Map<string, Card[]>();
  for (const c of cards) {
    const list = byNote.get(c.noteId);
    if (list) list.push(c);
    else byNote.set(c.noteId, [c]);
  }
  const out: NoteRow[] = [];
  for (const note of notes) {
    const list = byNote.get(note.id);
    if (list && list.length > 0) out.push({ note, cards: [...list].sort(slotOrder) });
  }
  return out;
}

/** The cards of one note in the given list, forward first. */
export function cardsOfNote<C extends Pick<Card, 'noteId' | 'slot'>>(cards: readonly C[], noteId: string): C[] {
  return cards.filter((c) => c.noteId === noteId).sort(slotOrder);
}

/** A card → note map, for notesToday and the bonus's sibling rule. */
export function noteIdsOf(cards: readonly Pick<Card, 'id' | 'noteId'>[]): Map<string, string> {
  return new Map(cards.map((c) => [c.id, c.noteId]));
}

/** What's wrong with a set of notes and cards, or null (D140's invariants; Restore and the tests use it). */
export type NoteProblem =
  | { kind: 'unknown-note'; cardId: string }
  | { kind: 'deck-mismatch'; cardId: string }
  | { kind: 'no-cards'; noteId: string }
  | { kind: 'duplicate-slot'; noteId: string }
  | { kind: 'rev-alone'; noteId: string }
  | { kind: 'card-id'; cardId: string }
  | { kind: 'blank-broken'; noteId: string }
  | { kind: 'blank-mismatch'; noteId: string };

/**
 * D140's invariants: every card's note exists and is in the card's deck; card.cardId = card.id; each note's
 * cards are exactly slotsOf(note): one 'fwd', and a 'rev' only on a 'reverse' note; no note without cards.
 * 'rev-alone' covers every other mismatch: no forward card, a reverse card (or a blank's card) on a 'basic' note,
 * or a 'reverse' note without its reverse card.
 * R-C3 (D152): a 'cloze' note's front must parse with at least one blank ('blank-broken'), and its cards' slots must
 * be exactly its blanks' ('blank-mismatch'), one card per number ('duplicate-slot').
 */
export function noteProblem(notes: readonly Note[], cards: readonly Pick<Card, 'id' | 'cardId' | 'noteId' | 'slot' | 'deckId'>[]): NoteProblem | null {
  const byId = new Map(notes.map((n) => [n.id, n]));
  const slots = new Map<string, CardSlot[]>();
  for (const c of cards) {
    const note = byId.get(c.noteId);
    if (!note) return { kind: 'unknown-note', cardId: c.id };
    if (note.deckId !== c.deckId) return { kind: 'deck-mismatch', cardId: c.id };
    if (c.cardId !== c.id) return { kind: 'card-id', cardId: c.id };
    const list = slots.get(c.noteId);
    if (list) list.push(c.slot);
    else slots.set(c.noteId, [c.slot]);
  }
  for (const note of notes) {
    const have = slots.get(note.id) ?? [];
    if (have.length === 0) return { kind: 'no-cards', noteId: note.id };
    if (new Set(have).size !== have.length) return { kind: 'duplicate-slot', noteId: note.id };
    if (note.kind === 'cloze') {
      const parse = blanksOf(note.front);
      if (parse.problem || parse.blanks.length === 0) return { kind: 'blank-broken', noteId: note.id };
      const want = new Set(parse.blanks.map((b) => slotOf(b.n)));
      if (have.length !== want.size || have.some((s) => !want.has(s as `c${number}`))) return { kind: 'blank-mismatch', noteId: note.id };
      continue;
    }
    if (have.some((s) => isClozeSlot(s))) return { kind: 'rev-alone', noteId: note.id };
    const fwd = have.filter((s) => s === 'fwd').length;
    const rev = have.filter((s) => s === 'rev').length;
    if (fwd > 1 || rev > 1) return { kind: 'duplicate-slot', noteId: note.id };
    if (fwd === 0 || (rev === 1 && note.kind !== 'reverse') || (note.kind === 'reverse' && rev === 0)) return { kind: 'rev-alone', noteId: note.id };
  }
  return null;
}
