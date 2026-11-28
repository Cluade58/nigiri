import { createDb, type Card, type DeckColour, type NigiriDb, type Note } from '../src/lib/db';
import { newId } from '../src/lib/ids';
import { faceOfCard } from '../src/lib/notes';
import { saveNoteText } from '../src/lib/saves';
import { createScheduler, newCardFields, reviewCard, type Grade, type Scheduler } from '../src/lib/scheduler';

export const T0 = new Date('2026-11-09T15:00:00Z');
export const SEC = 1000;
export const MIN = 60 * SEC;
export const DAY = 86_400_000;
export const at = (ms: number) => new Date(T0.getTime() + ms);

let cached: Promise<Scheduler> | null = null;
/** The real pinned ts-fsrs scheduler with spec §7's config, created once. */
export function scheduler(): Promise<Scheduler> {
  cached ??= createScheduler();
  return cached;
}

let n = 0;
export async function freshDb(): Promise<NigiriDb> {
  const db = createDb(`nigiri-test-${Date.now()}-${n++}`);
  await db.open();
  return db;
}

/** Each test card's text (R-C1: cards carry none; their note does), by card id. */
const TEXT = new Map<string, { front: string; back: string }>();

/**
 * A card record made the way Add card makes it (a Basic note's forward card, noteId = its id), without
 * touching the database. Its text is kept here: frontOf and noteOf read it.
 */
export function makeCard(s: Scheduler, deckId: string, createdAt: Date, front = 'Front', back = 'Back'): Card {
  const id = newId();
  TEXT.set(id, { front, back });
  return { ...newCardFields(s, id, createdAt), id, deckId, noteId: id, slot: 'fwd', createdAt };
}

/** A test card's front (what makeCard was given). */
export const frontOf = (card: Pick<Card, 'id'>): string => TEXT.get(card.id)?.front ?? '';

/** The Basic note a makeCard card belongs to. */
export function noteOf(card: Pick<Card, 'id' | 'deckId' | 'createdAt'>, origin?: 'paste'): Note {
  const text = TEXT.get(card.id) ?? { front: 'Front', back: 'Back' };
  return { id: card.id, deckId: card.deckId, kind: 'basic', ...text, createdAt: card.createdAt, ...(origin ? { origin } : {}) };
}

/** No notes reviewed today (D141's notesToday for a test with no reviews today, or one card per note). */
export const NO_NOTES: ReadonlySet<string> = new Set();

/** Applies a rating in memory (the same reviewCard the save uses). */
export function rate(s: Scheduler, card: Card, grade: Grade, now: Date): Card {
  return { ...card, ...reviewCard(s, card, grade, now).card };
}

export async function putDeck(db: NigiriDb, name = 'Biology', colour: DeckColour = 'green', createdAt = T0) {
  const deck = { id: newId(), name, colour, createdAt };
  await db.decks.add(deck);
  return deck;
}

/** A stored card's question (its face's prompt, through its note), given the notes it could belong to. */
export function promptsIn(notes: readonly Note[]): (card: Pick<Card, 'noteId' | 'slot'>) => string {
  const byId = new Map(notes.map((n) => [n.id, n]));
  return (card) => faceOfCard(byId, card).prompt;
}

/** The edit sheet's text-only save (review mode: no Both directions), as 'saved' or 'missing'. */
export async function saveText(db: NigiriDb, noteId: string, input: { front: string; back: string }): Promise<'saved' | 'missing'> {
  const res = await saveNoteText(db, await scheduler(), noteId, input, T0);
  // A text-only save never touches the reverse card, so it never asks to confirm.
  if (res.status === 'confirm') throw new Error('a text-only save asked to confirm');
  return res.status;
}

/** A stored note's front and back, or undefined. */
export async function textOf(db: NigiriDb, noteId: string): Promise<[string, string] | undefined> {
  const n = await db.notes.get(noteId);
  return n ? [n.front, n.back] : undefined;
}
