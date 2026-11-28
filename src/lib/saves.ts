// Every save (spec §3). A save is one Dexie transaction: it all happens, or nothing does.
// Callers keep what was typed or picked, turn their button off until the save settles, and say
// what to tap if it throws. Persistence is requested only after a transaction has committed.
import { blanksOf, countStarts, slotOf, type SaveRefusal } from './cloze';
import { DECK_COLOURS, MAX_ACCEPT, SETTINGS_ID, getSettings, type Card, type CardSlot, type Deck, type DeckColour, type NigiriDb, type Note, type Review } from './db';
import { newId } from './ids';
import { cardsOfNote, faceOf, kindOf, slotsOf } from './notes';
import { requestPersistence } from './persist';
import { newCardFields, pickSched, reviewCard, type Grade, type SchedFields, type Scheduler } from './scheduler';
import { MAX_MINUTES_PER_DAY, MIN_MINUTES_PER_DAY } from './testMode';
import { isDayKey } from './time';

/** What the review screen kept when the card appeared (spec §3, D10). */
export interface CardSnapshot {
  cardId: string;
  reps: number;
  /** lastReviewAt in milliseconds, or null on a new card. Compared by value. */
  lastReviewAtMs: number | null;
}

export function snapshotOf(card: Card): CardSnapshot {
  return { cardId: card.id, reps: card.reps, lastReviewAtMs: card.lastReviewAt ? card.lastReviewAt.getTime() : null };
}

/**
 * `before` (R-A, D133) is the card's scheduling fields as this save read them inside its transaction,
 * before the rating: exactly what Undo puts back.
 */
export type RatingResult = { status: 'saved'; card: Card; review: Review; before: SchedFields } | { status: 'stale' };

/**
 * Saves one rating. Re-reads the card inside one transaction over cards and reviews; if it's gone,
 * or another open copy of the app rated it since it appeared, nothing is saved ('stale'). Otherwise
 * review() runs on the stored copy, and the new scheduling fields and the review are written together.
 * Throws if the transaction fails: then no review is logged and the card is unchanged.
 */
export async function saveRating(
  db: NigiriDb,
  scheduler: Scheduler,
  snap: CardSnapshot,
  grade: Grade,
  tap: Date,
): Promise<RatingResult> {
  const result = await db.transaction('rw', db.cards, db.reviews, async (): Promise<RatingResult> => {
    const stored = await db.cards.get(snap.cardId);
    if (!stored) return { status: 'stale' };
    const storedLast = stored.lastReviewAt ? stored.lastReviewAt.getTime() : null;
    if (stored.reps !== snap.reps || storedLast !== snap.lastReviewAtMs) return { status: 'stale' };
    const before = pickSched(stored);
    const { card: sched, revlog } = reviewCard(scheduler, stored, grade, tap);
    const review: Review = { ...revlog, id: newId(), cardId: stored.id, deckId: stored.deckId };
    await db.cards.update(stored.id, sched);
    await db.reviews.add(review);
    return { status: 'saved', card: { ...stored, ...sched }, review, before };
  });
  if (result.status === 'saved') void requestPersistence();
  return result;
}

/** What Review keeps in memory about its last saved rating, so Undo can take it back (D126, D133). */
export interface UndoRecord {
  reviewId: string;
  cardId: string;
  /** The scheduling fields the rating's own save read, before the rating. */
  before: SchedFields;
  /** The card's reps and lastReviewAt (ms) right after the rating, to tell if anything rated it since. */
  afterReps: number;
  afterLastReviewAtMs: number | null;
}

export function undoRecordOf(saved: { card: Card; review: Review; before: SchedFields }): UndoRecord {
  return {
    reviewId: saved.review.id,
    cardId: saved.card.id,
    before: saved.before,
    afterReps: saved.card.reps,
    afterLastReviewAtMs: saved.card.lastReviewAt ? saved.card.lastReviewAt.getTime() : null,
  };
}

/**
 * Undo last rating (D126, D133): one transaction over cards and reviews. 'missing' when the card is gone,
 * or its review is gone or isn't that card's; 'changed' when the card's reps or lastReviewAt differ from
 * right after the rating (another window rated it, or it was already undone); both change nothing.
 * Otherwise the review is deleted and the card's scheduling fields are put back with update() from the
 * copy the rating read (never put(), never ts-fsrs rollback: the stored copy is the record), so a text
 * edit, a flag or a set-aside made since stays. Throws if the transaction fails: then nothing changed.
 */
export async function undoRating(db: NigiriDb, undo: UndoRecord): Promise<'undone' | 'changed' | 'missing'> {
  const status = await db.transaction('rw', db.cards, db.reviews, async () => {
    const stored = await db.cards.get(undo.cardId);
    if (!stored) return 'missing' as const;
    const review = await db.reviews.get(undo.reviewId);
    if (!review || review.cardId !== undo.cardId) return 'missing' as const;
    const storedLast = stored.lastReviewAt ? stored.lastReviewAt.getTime() : null;
    if (stored.reps !== undo.afterReps || storedLast !== undo.afterLastReviewAtMs) return 'changed' as const;
    await db.reviews.delete(undo.reviewId);
    await db.cards.update(undo.cardId, pickSched(undo.before));
    return 'undone' as const;
  });
  if (status === 'undone') void requestPersistence();
  return status;
}

/** One card id, or several (R-C1: the deck-mode sheet's pills act on both cards of a two-card row). */
type CardIds = string | readonly string[];
const idList = (ids: CardIds): readonly string[] => (typeof ids === 'string' ? [ids] : ids);

/**
 * One mark change over `ids` in one transaction. 'missing' when none of them is stored; a card that's gone
 * while another is there (a reverse card turned off in another tab) is skipped.
 */
async function markCards(db: NigiriDb, ids: CardIds, change: (stored: Card) => Partial<Card> | null): Promise<'saved' | 'missing'> {
  const status = await db.transaction('rw', db.cards, async () => {
    const list = idList(ids);
    const stored = await db.cards.bulkGet([...list]);
    if (stored.every((c) => c === undefined)) return 'missing' as const;
    for (const c of stored) {
      if (!c) continue;
      const patch = change(c);
      if (patch) await db.cards.update(c.id, patch);
    }
    return 'saved' as const;
  });
  if (status === 'saved') void requestPersistence();
  return status;
}

/**
 * Set card aside (D133, D135): it stops coming up until it's brought back. Writes only suspendedAt, never
 * a scheduling field; a card already set aside keeps its first time. 'missing' if the card is gone.
 */
export function setAside(db: NigiriDb, cardIds: CardIds, now: Date): Promise<'saved' | 'missing'> {
  return markCards(db, cardIds, (c) => (c.suspendedAt == null ? { suspendedAt: now } : null));
}

/**
 * Bring card back: closes the set-aside stretch into suspendedSpans and clears suspendedAt, in one
 * transaction. No scheduling field changes: the card is due by its old dueAt. A span never ends before it
 * starts (a clock set back meanwhile ends it where it started).
 */
export function bringBack(db: NigiriDb, cardIds: CardIds, now: Date): Promise<'saved' | 'missing'> {
  return markCards(db, cardIds, (c) => {
    const from = c.suspendedAt;
    if (from == null) return null;
    const to = new Date(Math.max(from.getTime(), now.getTime()));
    return { suspendedAt: null, suspendedSpans: [...(c.suspendedSpans ?? []), { from, to }] };
  });
}

/** Flag for later / Remove flag: a mark only, never a scheduling field. A card already flagged keeps its time. */
export function setFlag(db: NigiriDb, cardIds: CardIds, on: boolean, now: Date): Promise<'saved' | 'missing'> {
  return markCards(db, cardIds, (c) => {
    if (on && c.flaggedAt == null) return { flaggedAt: now };
    if (!on && c.flaggedAt != null) return { flaggedAt: null };
    return null;
  });
}

export class EmptySideError extends Error {
  /** `index`: which draft in a saveCards batch (0 for a single card). */
  constructor(
    readonly side: 'front' | 'back',
    readonly index = 0,
  ) {
    super(`The ${side} is empty.`);
  }
}

/**
 * R-C3 (D152, §3, §11.4): a front whose blanks can't be saved (the parser's refusal, no blank left in a Cloze card,
 * a review-mode edit that adds or removes a blank, or blanks typed into a Basic card). Nothing is saved; `refusal.at`
 * is the markup to select in Front. `index`: which draft in a saveCards batch.
 */
export class ClozeError extends Error {
  constructor(
    readonly refusal: SaveRefusal,
    readonly index = 0,
  ) {
    super(`The front's blanks can't be saved: ${refusal.kind}.`);
  }
}

export class MissingDeckError extends Error {
  constructor() {
    super('The deck is gone.');
  }
}

/** A side that's only spaces or line breaks is empty (D60). Text is saved without its outer spaces. */
export function cleanSide(text: string): string {
  return text.trim();
}

/**
 * R-C2 (D145): an Also accept list over MAX_ACCEPT lines. Nothing is saved; `count` is the list's lines (blank
 * lines dropped) for "Up to 10 lines. This has 12."; `index` which draft in a saveCards batch.
 */
export class AcceptListError extends Error {
  constructor(
    readonly side: 'back' | 'front',
    readonly count: number,
    readonly index = 0,
  ) {
    super(`Also accept for ${side === 'back' ? 'Back' : 'Front'} has ${count} lines (up to ${MAX_ACCEPT}).`);
  }
}

/** R-C2 (D144): an Also accept list as saved: one entry per line, each trimmed, blank lines dropped. */
export function cleanAccept(list: readonly string[] | undefined): string[] {
  return (list ?? [])
    .flatMap((entry) => entry.split(/\r\n?|\n/))
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

/** Both lists cleaned and checked: more than MAX_ACCEPT lines throws AcceptListError and nothing is saved. */
function checkedAccept(input: { acceptBack?: readonly string[]; acceptFront?: readonly string[] }, index = 0): { back: string[]; front: string[] } {
  const back = cleanAccept(input.acceptBack);
  const front = cleanAccept(input.acceptFront);
  if (back.length > MAX_ACCEPT) throw new AcceptListError('back', back.length, index);
  if (front.length > MAX_ACCEPT) throw new AcceptListError('front', front.length, index);
  return { back, front };
}

/** The answer-mode fields a new note carries: only the ones that are set (no key holds an empty value). */
function modeFields(type: boolean | undefined, back: readonly string[], front: readonly string[]): Pick<Note, 'answerMode' | 'acceptBack' | 'acceptFront'> {
  return {
    ...(type ? { answerMode: 'type' as const } : {}),
    ...(back.length > 0 ? { acceptBack: [...back] } : {}),
    ...(front.length > 0 ? { acceptFront: [...front] } : {}),
  };
}

/**
 * A new card: the scheduler's newCard with cardId = its own id, New and due `now`, never copying a schedule. R-A
 * (D133): not set aside, not flagged, never set aside before. Every save that makes a card (Add card, Paste a list,
 * Both directions turned on, a new blank) makes it here.
 */
function newCardOf(scheduler: Scheduler, at: Pick<Card, 'id' | 'deckId' | 'noteId' | 'slot'>, now: Date, createdAt: Date): Card {
  return { ...newCardFields(scheduler, at.id, now), ...at, createdAt, suspendedAt: null, flaggedAt: null, suspendedSpans: [] };
}

const sameList = (stored: readonly string[] | undefined, list: readonly string[]): boolean => {
  const a = stored ?? [];
  return a.length === list.length && a.every((x, i) => x === list[i]);
};

/**
 * One card to save (R-B, D137). The id is made before saving (Add card: when its D24 draft starts;
 * Paste a list: when the list is checked), so a retry after a save that committed can't make a second card.
 * R-C1 (D140): the draft becomes one note (with the draft's id) and its cards; `both` (Both directions) adds
 * the reverse card. Missing = off.
 */
export interface CardDraft {
  id: string;
  deckId: string;
  front: string;
  back: string;
  /**
   * R-C3 (D152): a Cloze draft (Add card sends it when Front holds a blank start; Paste a list never does). One card
   * per blank; the back is the optional Extra; `both`, `type` and the Also accept lists are ignored (never saved).
   */
  cloze?: boolean;
  both?: boolean;
  /** R-C2 (D144): Type the answer. Missing = off (Show answer). */
  type?: boolean;
  /** R-C2 (D145): Also accept for Back / Front, one entry per line (cleaned here). Missing = none. */
  acceptBack?: readonly string[];
  acceptFront?: readonly string[];
}

/** At most this many drafts in one saveCards (Paste a list's 100 rows). */
export const MAX_DRAFTS = 100;

/**
 * One draft's outcome: 'added' (a new note and its cards), or 'already' (its id was stored in that deck with
 * exactly this text and kind: a retry of a save that had committed, so nothing was written). `card` is the
 * forward card; `cards` all of them, forward first.
 */
export interface SavedDraft {
  draftId: string;
  note: Note;
  card: Card;
  cards: Card[];
  status: 'added' | 'already';
}

export interface SaveCardsResult {
  /** In draft order. */
  results: SavedDraft[];
  /** Each deck written to, with its card count after the save ("Saved. Biology has 12 cards."). */
  decks: Map<string, { deck: Deck; count: number }>;
}

/**
 * Is `draft` exactly the stored note: the same deck, the same front and back, outer spaces aside (D139), and
 * the same kind (D140: Both directions on or off)? Then saving it again is a retry of a save that committed
 * ('already'). Add card and Paste a list use it too, so the duplicate note leaves out only this very draft.
 * R-C2 (D144): the same answer mode and the same Also accept lists too.
 */
export function isRetry(
  stored: Pick<Note, 'deckId' | 'front' | 'back' | 'kind' | 'answerMode' | 'acceptBack' | 'acceptFront'> | undefined,
  draft: Pick<CardDraft, 'deckId' | 'front' | 'back' | 'cloze' | 'both' | 'type' | 'acceptBack' | 'acceptFront'>,
): boolean {
  const same = stored !== undefined && stored.deckId === draft.deckId && cleanSide(stored.front) === cleanSide(draft.front) && cleanSide(stored.back) === cleanSide(draft.back);
  // R-C3: a Cloze draft ignores its kept boxes and lists (never saved on a Cloze note).
  if (draft.cloze) return same && stored.kind === 'cloze';
  return (
    same &&
    stored.kind === kindOf(draft.both) &&
    (stored.answerMode === 'type') === (draft.type === true) &&
    sameList(stored.acceptBack, cleanAccept(draft.acceptBack)) &&
    sameList(stored.acceptFront, cleanAccept(draft.acceptFront))
  );
}

/**
 * The one way cards are made (D137): Add card and Paste a list both come here (dev seeds and Restore
 * write their own records). Every side is checked first, outside the transaction: an empty side throws
 * EmptySideError with that draft's index, and nothing is saved. Then one rw transaction over decks, notes
 * and cards: a missing deck throws MissingDeckError and nothing is saved. Each draft's id is looked up as a note:
 * - not stored: a new note (id = the draft's) and its cards (D140): the forward card's id is the note's,
 *   the reverse card's a new one; each from the scheduler's newCard with cardId = its own id, New and due
 *   now, no marks; origin 'paste' goes on the note when given. A batch's k new cards get createdAt
 *   now − (k−1−i) ms over the cards in list order (forward, then reverse), so writing order (D3) follows the
 *   list; the note's createdAt is its forward card's.
 * - stored in the same deck with the same front, back and kind, outer spaces aside ('already'): a retry of a
 *   save that committed. Nothing is written at all.
 * - stored with anything else (another deck, other text, another kind): a fresh id for the note and its
 *   cards (D139). An authoring save never changes an existing note: a card's memory belongs to the text it
 *   was reviewed on, and only the edit sheet's saveNoteText changes text. Re-id'd drafts count in k.
 * R-C3 (D152): a Cloze draft (cloze: true) is checked by blanksOf first (a refusal throws ClozeError, nothing is
 * saved) and makes a 'cloze' note with one New card per blank in number order ('c1', 'c3', ...), createdAt in that
 * order; its back (Extra) may be empty, and it never gets an answer mode or Also accept lists. Paste never sends one.
 */
export async function saveCards(
  db: NigiriDb,
  scheduler: Scheduler,
  drafts: readonly CardDraft[],
  now: Date,
  opts: { origin?: 'paste' } = {},
): Promise<SaveCardsResult> {
  if (drafts.length > MAX_DRAFTS) throw new Error(`At most ${MAX_DRAFTS} cards at a time.`);
  const clean = drafts.map((d, index) => {
    const front = cleanSide(d.front);
    const back = cleanSide(d.back);
    if (!front) throw new EmptySideError('front', index);
    if (d.cloze) {
      // R-C3 (§3): the front must parse fully, with at least one blank; Extra may be empty. No boxes, no lists.
      const parse = blanksOf(front);
      if (parse.problem) throw new ClozeError(parse.problem, index);
      if (parse.blanks.length === 0) throw new ClozeError({ kind: 'zero' }, index);
      const slots: CardSlot[] = parse.blanks.map((b) => b.n).sort((a, b) => a - b).map(slotOf);
      return { ...d, front, back, cloze: true, both: false, type: false, acceptBack: [], acceptFront: [], slots };
    }
    if (!back) throw new EmptySideError('back', index);
    // R-C2 (D145): more than 10 Also accept lines on either side: nothing saves.
    const accept = checkedAccept(d, index);
    return { ...d, front, back, cloze: false, acceptBack: accept.back, acceptFront: accept.front, slots: slotsOf({ kind: kindOf(d.both) }) };
  });
  const seen = new Set<string>();
  for (const d of clean) {
    if (seen.has(d.id)) throw new Error('Two drafts share an id.');
    seen.add(d.id);
  }
  if (clean.length === 0) return { results: [], decks: new Map() };
  const result = await db.transaction('rw', [db.decks, db.notes, db.cards], async (): Promise<SaveCardsResult> => {
    const deckIds = [...new Set(clean.map((s) => s.deckId))];
    const decks = new Map<string, Deck>();
    for (const id of deckIds) {
      const deck = await db.decks.get(id);
      if (!deck) throw new MissingDeckError();
      decks.set(id, deck);
    }
    const stored = await db.notes.bulkGet(clean.map((s) => s.id));
    // Only an exact retry is 'already'; every other draft is new, so k counts the re-id'd ones too.
    const fresh = clean.map((s, i) => !isRetry(stored[i], s));
    const k = clean.reduce((sum, s, i) => sum + (fresh[i] ? s.slots.length : 0), 0);
    let n = 0;
    const results: SavedDraft[] = [];
    const notesToAdd: Note[] = [];
    const cardsToAdd: Card[] = [];
    const already = clean.filter((_, i) => !fresh[i]).map((s) => s.id);
    const alreadyCards = already.length > 0 ? await db.cards.where('noteId').anyOf(already).toArray() : [];
    for (const [i, s] of clean.entries()) {
      const old = stored[i];
      if (!fresh[i] && old) {
        const cards = cardsOfNote(alreadyCards, old.id);
        results.push({ draftId: s.id, note: old, card: cards[0], cards, status: 'already' });
        continue;
      }
      // An id already used by another note (another deck, other text or kind): a new note with its own id.
      const noteId = old ? newId() : s.id;
      const kind = kindOf(s.both, s.cloze);
      // R-C3: a Cloze note's cards in number order; the first card's id is the note's (as the forward card's), but
      // nothing may rely on it.
      const cards: Card[] = s.slots.map((slot, j) => {
        const createdAt = new Date(now.getTime() - (k - 1 - n));
        n += 1;
        return newCardOf(scheduler, { id: j === 0 ? noteId : newId(), deckId: s.deckId, noteId, slot }, now, createdAt);
      });
      const note: Note = {
        id: noteId,
        deckId: s.deckId,
        kind,
        front: s.front,
        back: s.back,
        createdAt: cards[0].createdAt,
        ...(opts.origin ? { origin: opts.origin } : {}),
        ...modeFields(s.type, s.acceptBack, s.acceptFront),
      };
      notesToAdd.push(note);
      cardsToAdd.push(...cards);
      results.push({ draftId: s.id, note, card: cards[0], cards, status: 'added' });
    }
    if (notesToAdd.length > 0) {
      await db.notes.bulkAdd(notesToAdd);
      await db.cards.bulkAdd(cardsToAdd);
    }
    const counts = new Map<string, { deck: Deck; count: number }>();
    for (const [id, deck] of decks) counts.set(id, { deck, count: await db.cards.where('deckId').equals(id).count() });
    return { results, decks: counts };
  });
  void requestPersistence();
  return result;
}

export interface AddCardResult {
  /** The forward card. */
  card: Card;
  /** Every card the note has, forward first (two with Both directions). */
  cards: Card[];
  note: Note;
  deck: Deck;
  /** The deck's card count after the save, for "Saved. Biology has 12 cards." */
  count: number;
  status: 'added' | 'already';
}

/** Add card's Save card: one draft through saveCards (D137). `id` is the D24 draft's; a new one when missing. */
export async function addCard(
  db: NigiriDb,
  scheduler: Scheduler,
  input: Omit<CardDraft, 'id'> & { id?: string },
  now: Date,
): Promise<AddCardResult> {
  const { results, decks } = await saveCards(db, scheduler, [{ ...input, id: input.id ?? newId() }], now);
  const [one] = results;
  const { deck, count } = decks.get(one.note.deckId)!;
  return { card: one.card, cards: one.cards, note: one.note, deck, count, status: one.status };
}

export async function createDeck(db: NigiriDb, input: { name: string; colour: DeckColour }, now: Date): Promise<Deck> {
  const name = input.name.trim();
  if (!name) throw new Error('A deck needs a name.');
  const deck: Deck = { id: newId(), name, colour: input.colour, createdAt: now };
  await db.transaction('rw', db.decks, async () => {
    await db.decks.add(deck);
  });
  void requestPersistence();
  return deck;
}

/**
 * What saveNoteText saved: the note as stored, its cards now (forward first) and the deck's card count after
 * the save ("Saved. Biology has 15 cards."), or 'missing'. 'confirm' (D143(3)): turning Both directions off
 * found more reviews on the reverse card than the sheet had asked about, so nothing was written and the sheet
 * asks again with `reviews`. R-C3 (§5, §11.7): or removed blanks whose cards have more reviews than the sheet asked
 * about; `removed` then holds those blanks' words as stored, in number order, for the confirm's title and body.
 */
export type NoteTextResult =
  | { status: 'saved'; note: Note; cards: Card[]; count: number }
  | { status: 'missing' }
  | { status: 'confirm'; reviews: number; removed?: string[] };

/** What one edit sheet save sends (deck mode or review mode). */
export interface NoteTextInput {
  front: string;
  back: string;
  both?: boolean;
  reverseReviews?: number;
  type?: boolean;
  acceptBack?: readonly string[];
  acceptFront?: readonly string[];
  /** R-C3: the review count the removal confirm showed (0 when it didn't ask). */
  removedReviews?: number;
  /** R-C3 (D120, §5): the review's sheet, which may reword a blank but never add or remove one. */
  reviewMode?: boolean;
}

type InnerResult = NoteTextResult | { status: 'refused'; refusal: SaveRefusal } | { status: 'empty-back' };

/**
 * R-C3 (§5): a Cloze note's edit, inside saveNoteText's transaction. The front must parse with at least one blank
 * (review mode: with exactly the stored blanks' numbers; any other change, broken markup included, is 'locked').
 * Kept numbers: only the words change, so no card is touched and every schedule stays byte-identical. Removed numbers:
 * their cards and reviews are deleted (D5), after the confirm when any has reviews; the count is read again here,
 * and a higher one returns 'confirm' with nothing written (as D143(3)). Added numbers: a New card each, made now with
 * its own id, due now, never copying a schedule (createdAt in number order). The note keeps kind 'cloze' and never
 * gets an answer mode or Also accept lists.
 */
async function saveClozeText(db: NigiriDb, scheduler: Scheduler, note: Note, cards: Card[], front: string, back: string, input: NoteTextInput, now: Date): Promise<InnerResult> {
  const parse = blanksOf(front);
  const stored = new Map<string, Card>(cards.map((c) => [c.slot, c]));
  if (input.reviewMode) {
    const same = !parse.problem && parse.blanks.length === cards.length && parse.blanks.every((b) => stored.has(slotOf(b.n)));
    if (!same) return { status: 'refused', refusal: { kind: 'locked', at: parse.problem?.at } };
  }
  if (parse.problem) return { status: 'refused', refusal: parse.problem };
  if (parse.blanks.length === 0) return { status: 'refused', refusal: { kind: 'zero' } };
  const numbers = parse.blanks.map((b) => b.n).sort((a, b) => a - b);
  const wanted = new Set<string>(numbers.map(slotOf));
  const removed = cards.filter((c) => !wanted.has(c.slot));
  const added = numbers.filter((n) => !stored.has(slotOf(n)));
  if (removed.length > 0) {
    const ids = removed.map((c) => c.id);
    const reviews = await db.reviews.where('cardId').anyOf(ids).count();
    if (reviews > (input.removedReviews ?? 0)) {
      const words = cardsOfNote(removed, note.id).map((c) => faceOf(note, c.slot).answer);
      return { status: 'confirm', reviews, removed: words };
    }
    await db.reviews.where('cardId').anyOf(ids).delete();
    await db.cards.bulkDelete(ids);
  }
  if (added.length > 0) {
    const k = added.length;
    await db.cards.bulkAdd(
      added.map((n, i) => newCardOf(scheduler, { id: newId(), deckId: note.deckId, noteId: note.id, slot: slotOf(n) }, now, new Date(now.getTime() - (k - 1 - i)))),
    );
  }
  await db.notes.update(note.id, { front, back });
  const after = await db.cards.where('noteId').equals(note.id).toArray();
  const count = await db.cards.where('deckId').equals(note.deckId).count();
  return { status: 'saved', note: { ...note, front, back }, cards: cardsOfNote(after, note.id), count };
}

/**
 * The edit sheet's Save changes (spec §3, D140, D141): one rw transaction over notes, cards and reviews.
 * The text goes on the note only; no card's schedule changes. `both` (deck mode only, and only when the box
 * changed, D143(3); undefined in review mode, where the structure is locked, D120, and for a text-only save,
 * so a reverse card added or removed in another tab meanwhile stays as it is):
 * - turned on: a reverse card is added only if none exists (two taps or two tabs make one), New and due now,
 *   created now, its own id and cardId; it never copies the forward card's schedule. The note becomes 'reverse'.
 * - turned off: the reverse card and its reviews are deleted (D5). The note becomes 'basic'. `reverseReviews`
 *   is the count the sheet's confirm showed (0 when it didn't ask): if the reverse card has more reviews now
 *   (rated in another tab since), nothing is written and the result is 'confirm' with the new count.
 * 'missing' when the note is gone (deleted in another tab).
 * R-C2 (D144, D145): `type` (deck mode, only when the box changed) sets or removes the answer mode; each Also
 * accept list (only when it changed) replaces the stored one, an empty list removing it. Undefined leaves it as
 * stored: unticking Type the answer keeps the lists, so nothing typed is lost. No card is touched by either.
 * R-C3 (D152, D154): a Cloze note goes through saveClozeText (its Extra may be empty; boxes and lists are ignored).
 * A Basic or Reverse note whose front gains blank starts beyond its stored front's is refused (ClozeError 'gain'),
 * so literal braces it already holds (a pasted card) stay editable. Refusals throw after the transaction, which then
 * wrote nothing.
 */
export async function saveNoteText(db: NigiriDb, scheduler: Scheduler, noteId: string, input: NoteTextInput, now: Date): Promise<NoteTextResult> {
  const front = cleanSide(input.front);
  const back = cleanSide(input.back);
  if (!front) throw new EmptySideError('front');
  // CR-20A: an empty back is refused before the Also accept lists are checked, as before R-C3. Only a Basic or
  // Reverse note's back must be there (the transaction says 'empty-back'); a Cloze note ignores the lists.
  const accept = back ? checkedAccept(input) : { back: [], front: [] };
  const result = await db.transaction('rw', [db.notes, db.cards, db.reviews], async (): Promise<InnerResult> => {
    const note = await db.notes.get(noteId);
    if (!note) return { status: 'missing' };
    const cards = await db.cards.where('noteId').equals(noteId).toArray();
    if (note.kind === 'cloze') return saveClozeText(db, scheduler, note, cards, front, back, input, now);
    if (!back) return { status: 'empty-back' };
    if (countStarts(front) > countStarts(note.front)) return { status: 'refused', refusal: { kind: 'gain' } };
    const rev = cards.find((c) => c.slot === 'rev');
    let kind = note.kind;
    if (input.both === true) {
      kind = 'reverse';
      if (!rev) await db.cards.add(newCardOf(scheduler, { id: newId(), deckId: note.deckId, noteId, slot: 'rev' }, now, now));
    } else if (input.both === false) {
      kind = 'basic';
      if (rev) {
        const reviews = await db.reviews.where('cardId').equals(rev.id).count();
        if (reviews > (input.reverseReviews ?? 0)) return { status: 'confirm', reviews };
        await db.reviews.where('cardId').equals(rev.id).delete();
        await db.cards.delete(rev.id);
      }
    }
    // update(), not put(): only these fields change. Dexie deletes a field whose new value is undefined.
    const changes: Partial<Note> = { front, back, kind };
    if (input.type !== undefined) changes.answerMode = input.type ? 'type' : undefined;
    if (input.acceptBack !== undefined) changes.acceptBack = accept.back.length > 0 ? accept.back : undefined;
    if (input.acceptFront !== undefined) changes.acceptFront = accept.front.length > 0 ? accept.front : undefined;
    await db.notes.update(noteId, changes);
    const after = await db.cards.where('noteId').equals(noteId).toArray();
    const count = await db.cards.where('deckId').equals(note.deckId).count();
    const saved: Note = { ...note, ...changes };
    for (const key of Object.keys(saved) as (keyof Note)[]) if (saved[key] === undefined) delete saved[key];
    return { status: 'saved', note: saved, cards: cardsOfNote(after, noteId), count };
  });
  if (result.status === 'empty-back') throw new EmptySideError('back');
  if (result.status === 'refused') throw new ClozeError(result.refusal);
  if (result.status === 'saved') void requestPersistence();
  return result;
}

/**
 * Save test / Remove test (step 3; the screen is build pass B2). One test per deck. They write only
 * the tests store: a test never changes a card's schedule (D29).
 */
export async function saveTest(db: NigiriDb, deckId: string, date: string): Promise<void> {
  if (!isDayKey(date)) throw new Error(`Not a calendar day: ${date}`);
  await db.transaction('rw', db.tests, async () => {
    await db.tests.put({ deckId, date });
  });
  void requestPersistence();
}

/**
 * Save test on the test screen: the test and the minutes-a-day number, in one transaction, so a
 * failure changes neither. Still never writes a card (D29). The date must be a real calendar day.
 */
export async function saveTestPlan(db: NigiriDb, input: { deckId: string; date: string; minutesPerDay: number }): Promise<void> {
  const { deckId, date, minutesPerDay } = input;
  if (!isDayKey(date)) throw new Error(`Not a calendar day: ${date}`);
  if (!Number.isInteger(minutesPerDay) || minutesPerDay < MIN_MINUTES_PER_DAY || minutesPerDay > MAX_MINUTES_PER_DAY) {
    throw new Error(`Minutes a day out of range: ${minutesPerDay}`);
  }
  await db.transaction('rw', db.decks, db.tests, db.settings, async () => {
    if (!(await db.decks.get(deckId))) throw new MissingDeckError();
    const settings = await getSettings(db);
    await db.tests.put({ deckId, date });
    await db.settings.put({ ...settings, id: SETTINGS_ID, minutesPerDay });
  });
  void requestPersistence();
}

export async function removeTest(db: NigiriDb, deckId: string): Promise<void> {
  await db.transaction('rw', db.tests, async () => {
    await db.tests.delete(deckId);
  });
}

/**
 * Delete card / Delete both cards (D5, D140): the note, all its cards and their reviews, in one transaction.
 * 'missing' when the note was already gone.
 */
export async function deleteNote(db: NigiriDb, noteId: string): Promise<'deleted' | 'missing'> {
  const status = await db.transaction('rw', [db.notes, db.cards, db.reviews], async () => {
    const note = await db.notes.get(noteId);
    const cardIds = await db.cards.where('noteId').equals(noteId).primaryKeys();
    if (!note && cardIds.length === 0) return 'missing' as const;
    if (cardIds.length > 0) {
      await db.reviews.where('cardId').anyOf(cardIds).delete();
      await db.cards.bulkDelete(cardIds);
    }
    await db.notes.delete(noteId);
    return 'deleted' as const;
  });
  if (status === 'deleted') void requestPersistence();
  return status;
}

export class EmptyDeckNameError extends Error {
  constructor() {
    super('A deck needs a name.');
  }
}

/**
 * Edit deck's Save changes (v3 A1): the name and the colour only. The deck is re-read inside one
 * transaction and changed with update(), never put() from an object read earlier, so a deck deleted
 * in another tab stays deleted ('missing'). No card, review, test or schedule is touched.
 */
export async function saveDeckSettings(db: NigiriDb, deckId: string, input: { name: string; colour: DeckColour }): Promise<'saved' | 'missing'> {
  const name = input.name.trim();
  if (!name) throw new EmptyDeckNameError();
  if (!(DECK_COLOURS as readonly string[]).includes(input.colour)) throw new Error(`Not a deck colour: ${input.colour}`);
  const status = await db.transaction('rw', db.decks, async () => {
    if (!(await db.decks.get(deckId))) return 'missing' as const;
    await db.decks.update(deckId, { name, colour: input.colour });
    return 'saved' as const;
  });
  if (status === 'saved') void requestPersistence();
  return status;
}

/** What the delete dialog lists, read once when it opens (v3 A2). Null when the deck is gone. */
export interface DeckDeleteFacts {
  name: string;
  cards: number;
  /** The deck's saved test day, if it has one. */
  testDate: string | null;
}

export async function readDeckDeleteFacts(db: NigiriDb, deckId: string): Promise<DeckDeleteFacts | null> {
  return db.transaction('r', db.decks, db.cards, db.tests, async () => {
    const deck = await db.decks.get(deckId);
    if (!deck) return null;
    const [cards, test] = await Promise.all([db.cards.where('deckId').equals(deckId).count(), db.tests.get(deckId)]);
    return { name: deck.name, cards, testDate: test?.date ?? null };
  });
}

/**
 * Delete deck (v3 A2, LS-6): one transaction over decks, notes, cards, reviews and tests. The deck's card
 * ids are read inside it, so a card added in another tab a moment earlier goes too; reviews go by card id,
 * with their cards (D5), then the cards, the notes (D140), the test and the deck. A deck that's already gone
 * is a no-op ('missing'), not an error. If anything throws, nothing is deleted.
 */
export async function deleteDeck(db: NigiriDb, deckId: string): Promise<'deleted' | 'missing'> {
  const status = await db.transaction('rw', [db.decks, db.notes, db.cards, db.reviews, db.tests], async () => {
    if (!(await db.decks.get(deckId))) return 'missing' as const;
    const cardIds = await db.cards.where('deckId').equals(deckId).primaryKeys();
    if (cardIds.length > 0) {
      await db.reviews.where('cardId').anyOf(cardIds).delete();
      await db.cards.bulkDelete(cardIds);
    }
    await db.notes.where('deckId').equals(deckId).delete();
    await db.tests.delete(deckId);
    await db.decks.delete(deckId);
    return 'deleted' as const;
  });
  if (status === 'deleted') void requestPersistence();
  return status;
}
